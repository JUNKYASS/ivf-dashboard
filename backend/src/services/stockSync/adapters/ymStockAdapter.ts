import axios from 'axios';
import { YM_API_BASE_URL } from '../../../constants';
import { normalizeArticle } from '../../mappingLookupService';
import { fetchFbsCampaignContext, fetchYmBusinessId, ymHeaders } from '../../ymApiUtils';
import { mapYmOrderStatus } from '../orderStatus';
import type { ChannelId, MpRef, OrderLineSnapshot, PushItem, PushResult, WarehouseOption } from '../types';
import type { FetchOrdersCtx, StockChannelAdapter } from './types';
import { chunk, createThrottle } from './throttle';

type YmOrder = {
  orderId?: number;
  status?: string;
  substatus?: string;
  creationDate?: string;
  items?: Array<{ offerId?: string; count?: number }>;
};

function appendYmOrders(lines: OrderLineSnapshot[], channelId: ChannelId, orders: YmOrder[]): void {
  for (const order of orders) {
    if (order.orderId === undefined) continue;
    const mapped = mapYmOrderStatus(order.status, order.substatus);
    for (const item of order.items ?? []) {
      const offerId = item.offerId?.trim();
      if (!offerId) continue;
      lines.push({
        channelId,
        orderId: String(order.orderId),
        lineKey: offerId,
        mpArticle: offerId,
        qty: item.count && item.count > 0 ? item.count : 1,
        state: mapped.state,
        mpStatus: `${order.status ?? ''}/${order.substatus ?? ''}`,
        createdAtMp: order.creationDate ?? null,
        warning: mapped.warning,
      });
    }
  }
}

export function createYmStockAdapter(channelId: ChannelId, apiToken: string): StockChannelAdapter {
  const headers = ymHeaders(apiToken);
  const wait = createThrottle(220);
  const configured = Boolean(apiToken);

  async function ymPost<T>(url: string, body: unknown, params?: Record<string, unknown>): Promise<T> {
    await wait();
    const response = await axios.post<T>(url, body, { headers, params, timeout: 60_000 });
    return response.data;
  }

  return {
    configured,
    async listWarehouses(): Promise<WarehouseOption[]> {
      const businessId = await fetchYmBusinessId(apiToken);
      const data = await ymPost<{
        result?: { warehouses?: Array<{ id?: number; name?: string; models?: Array<{ placementType?: string }> }> };
      }>(`${YM_API_BASE_URL}/v3/businesses/${businessId}/warehouses`, {});
      return (data.result?.warehouses ?? [])
        .filter((warehouse) => warehouse.id && warehouse.models?.some((model) => model.placementType === 'FBS'))
        .map((warehouse) => ({
          id: String(warehouse.id),
          name: warehouse.name?.trim() || String(warehouse.id),
        }));
    },
    async resolveRefs(mpArticles: string[]): Promise<Map<string, MpRef>> {
      const businessId = await fetchYmBusinessId(apiToken);
      const wanted = new Set(mpArticles.map(normalizeArticle));
      const found = new Map<string, MpRef>();
      let pageToken: string | undefined;
      for (let page = 0; page < 80; page += 1) {
        const data = await ymPost<{
          result?: { offerMappings?: Array<{ offer?: { offerId?: string } }>; paging?: { nextPageToken?: string } };
        }>(
          `${YM_API_BASE_URL}/v2/businesses/${businessId}/offer-mappings`,
          {},
          { limit: 200, ...(pageToken ? { page_token: pageToken } : {}) },
        );
        for (const mapping of data.result?.offerMappings ?? []) {
          const offerId = mapping.offer?.offerId?.trim();
          if (!offerId) continue;
          const key = normalizeArticle(offerId);
          if (wanted.has(key)) found.set(key, { offerId });
        }
        pageToken = data.result?.paging?.nextPageToken;
        if (!pageToken || found.size === wanted.size) break;
      }
      return found;
    },
    async fetchOrders(ctx: FetchOrdersCtx): Promise<OrderLineSnapshot[]> {
      const { businessId, campaignIds } = await fetchFbsCampaignContext(apiToken);
      const from = new Date(Date.now() - ctx.lookbackDays * 864e5).toISOString();
      const lines: OrderLineSnapshot[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < 40; page += 1) {
        const data = await ymPost<{
          orders?: Array<{
            orderId?: number;
            status?: string;
            substatus?: string;
            creationDate?: string;
            items?: Array<{ offerId?: string; count?: number }>;
          }>;
          paging?: { nextPageToken?: string };
        }>(
          `${YM_API_BASE_URL}/v1/businesses/${businessId}/orders`,
          {
            campaignIds,
            programTypes: ['FBS'],
            dates: { updateDateFrom: from, updateDateTo: new Date().toISOString() },
            fake: false,
          },
          { limit: 50, ...(pageToken ? { pageToken } : {}) },
        );
        appendYmOrders(lines, channelId, data.orders ?? []);
        pageToken = data.paging?.nextPageToken;
        if (!pageToken) break;
      }

      const seen = new Set(lines.map((line) => line.orderId));
      const missing = ctx.openOrderIds.filter((id) => !seen.has(id)).map((id) => Number(id)).filter(Number.isFinite);
      for (const batch of chunk(missing, 50)) {
        if (batch.length === 0) continue;
        const data = await ymPost<{
          orders?: Array<{
            orderId?: number;
            status?: string;
            substatus?: string;
            creationDate?: string;
            items?: Array<{ offerId?: string; count?: number }>;
          }>;
        }>(`${YM_API_BASE_URL}/v1/businesses/${businessId}/orders`, {
          campaignIds,
          programTypes: ['FBS'],
          orderIds: batch,
          fake: false,
        });
        appendYmOrders(lines, channelId, data.orders ?? []);
      }
      return lines;
    },
    async pushStocks(warehouseId: string, items: PushItem[]): Promise<PushResult[]> {
      const businessId = await fetchYmBusinessId(apiToken);
      const results: PushResult[] = [];
      for (const batch of chunk(items, 500)) {
        const data = await ymPost<{
          result?: { rejectedOffers?: Array<{ offerId?: string; reason?: string }> };
          status?: string;
        }>(`${YM_API_BASE_URL}/v4/businesses/${businessId}/offers/stocks/update`, {
          offers: batch.map((item) => ({
            offerId: item.ref.offerId ?? item.mpArticle,
            partnerWarehouseId: Number(warehouseId),
            count: item.qty,
          })),
        });
        const rejected = new Map(
          (data.result?.rejectedOffers ?? []).map((row) => [normalizeArticle(row.offerId ?? ''), row.reason || 'отклонено']),
        );
        for (const item of batch) {
          const reason = rejected.get(normalizeArticle(item.ref.offerId ?? item.mpArticle));
          results.push(reason ? { article: item.article, ok: false, error: reason } : { article: item.article, ok: true });
        }
      }
      return results;
    },
    async readStocks(warehouseId: string, items: PushItem[]): Promise<Map<string, number>> {
      const businessId = await fetchYmBusinessId(apiToken);
      const out = new Map<string, number>();
      for (const batch of chunk(items, 100)) {
        const data = await ymPost<{
          result?: { offers?: Array<{ offerId?: string; stocks?: Array<{ type?: string; count?: number }> }> };
        }>(`${YM_API_BASE_URL}/v3/businesses/${businessId}/offers/stocks`, {
          partnerWarehouseId: Number(warehouseId),
          offerIds: batch.map((item) => item.ref.offerId ?? item.mpArticle),
        });
        for (const offer of data.result?.offers ?? []) {
          const offerId = offer.offerId?.trim();
          if (!offerId) continue;
          const available = offer.stocks?.find((stock) => stock.type === 'AVAILABLE' || stock.type === 'FIT');
          out.set(normalizeArticle(offerId), available?.count ?? 0);
        }
      }
      return out;
    },
  };
}
