import { OZON_API_BASE_URL } from '../../../constants';
import { ozonPost, ozonRequestHeaders } from '../../ozonHttpClient';
import { normalizeArticle } from '../../mappingLookupService';
import { mapOzonPostingStatus } from '../orderStatus';
import type { ChannelId, MpRef, OrderLineSnapshot, PushItem, PushResult, WarehouseOption } from '../types';
import type { FetchOrdersCtx, StockChannelAdapter } from './types';
import { chunk } from './throttle';

type OzonWarehouse = {
  warehouse_id?: number;
  name?: string;
  status?: string;
  is_rfbs?: boolean;
  warehouse_type?: string;
};

type OzonPosting = {
  posting_number?: string;
  status?: string;
  in_process_at?: string;
  cancellation?: { cancelled_after_ship?: boolean };
  products?: Array<{ offer_id?: string; quantity?: number }>;
};

export function createOzonStockAdapter(
  channelId: ChannelId,
  clientId: string,
  apiKey: string,
): StockChannelAdapter {
  const headers = ozonRequestHeaders(clientId, apiKey);
  const configured = Boolean(clientId && apiKey);

  async function listPostings(since: Date): Promise<OzonPosting[]> {
    const collected: OzonPosting[] = [];
    let cursor = '';
    for (let page = 0; page < 50; page += 1) {
      const body: Record<string, unknown> = {
        filter: { since: since.toISOString(), to: new Date().toISOString() },
        limit: 100,
      };
      if (cursor) body.cursor = cursor;
      const data = await ozonPost<{ postings?: OzonPosting[]; has_next?: boolean; cursor?: string }>(
        `${OZON_API_BASE_URL}/v4/posting/fbs/list`,
        body,
        headers,
        { timeout: 60_000 },
      );
      collected.push(...(data.postings ?? []));
      if (!data.has_next || !data.cursor) break;
      cursor = data.cursor;
    }
    return collected;
  }

  return {
    configured,
    async listWarehouses(): Promise<WarehouseOption[]> {
      const data = await ozonPost<{ warehouses?: OzonWarehouse[] }>(
        `${OZON_API_BASE_URL}/v2/warehouse/list`,
        { limit: 50 },
        headers,
      );
      return (data.warehouses ?? [])
        .filter((warehouse) => warehouse.status === 'created' && warehouse.is_rfbs !== true && warehouse.warehouse_id)
        .map((warehouse) => ({
          id: String(warehouse.warehouse_id),
          name: warehouse.name?.trim() || String(warehouse.warehouse_id),
        }));
    },
    async resolveRefs(mpArticles: string[]): Promise<Map<string, MpRef>> {
      const wanted = new Set(mpArticles.map(normalizeArticle));
      const found = new Map<string, MpRef>();
      let lastId = '';
      for (let page = 0; page < 30; page += 1) {
        const data = await ozonPost<{ result?: { items?: Array<{ offer_id?: string }>; last_id?: string } }>(
          `${OZON_API_BASE_URL}/v3/product/list`,
          { filter: { visibility: 'ALL' }, limit: 1000, last_id: lastId },
          headers,
        );
        const items = data.result?.items ?? [];
        for (const item of items) {
          const offerId = item.offer_id?.trim();
          if (!offerId) continue;
          const key = normalizeArticle(offerId);
          if (wanted.has(key)) found.set(key, { offerId });
        }
        lastId = data.result?.last_id ?? '';
        if (items.length < 1000 || !lastId || found.size === wanted.size) break;
      }
      return found;
    },
    async fetchOrders(ctx: FetchOrdersCtx): Promise<OrderLineSnapshot[]> {
      const since = new Date(Date.now() - ctx.lookbackDays * 864e5);
      const postings = await listPostings(since);
      const seen = new Set(postings.map((posting) => posting.posting_number).filter(Boolean));
      for (const postingNumber of ctx.openOrderIds) {
        if (seen.has(postingNumber)) continue;
        try {
          const data = await ozonPost<{ result?: OzonPosting }>(
            `${OZON_API_BASE_URL}/v3/posting/fbs/get`,
            { posting_number: postingNumber },
            headers,
          );
          if (data.result) postings.push(data.result);
        } catch {
          // Отправление могло уйти из окна; следующий цикл или ручная сверка.
        }
      }

      const lines: OrderLineSnapshot[] = [];
      for (const posting of postings) {
        const orderId = posting.posting_number?.trim();
        if (!orderId) continue;
        const mapped = mapOzonPostingStatus(posting.status, Boolean(posting.cancellation?.cancelled_after_ship));
        for (const product of posting.products ?? []) {
          const offerId = product.offer_id?.trim();
          if (!offerId) continue;
          lines.push({
            channelId,
            orderId,
            lineKey: offerId,
            mpArticle: offerId,
            qty: product.quantity && product.quantity > 0 ? product.quantity : 1,
            state: mapped.state,
            mpStatus: posting.status ?? '',
            createdAtMp: posting.in_process_at ?? null,
            warning: mapped.warning,
          });
        }
      }
      return lines;
    },
    async pushStocks(warehouseId: string, items: PushItem[]): Promise<PushResult[]> {
      const results: PushResult[] = [];
      for (const batch of chunk(items, 100)) {
        const data = await ozonPost<{
          result?: Array<{ offer_id?: string; updated?: boolean; errors?: Array<{ message?: string; code?: string }> }>;
        }>(
          `${OZON_API_BASE_URL}/v2/products/stocks`,
          {
            stocks: batch.map((item) => ({
              offer_id: item.ref.offerId ?? item.mpArticle,
              stock: item.qty,
              warehouse_id: Number(warehouseId),
            })),
          },
          headers,
        );
        const byOffer = new Map((data.result ?? []).map((row) => [normalizeArticle(row.offer_id ?? ''), row]));
        for (const item of batch) {
          const row = byOffer.get(normalizeArticle(item.ref.offerId ?? item.mpArticle));
          if (row?.updated) {
            results.push({ article: item.article, ok: true });
          } else {
            const error = row?.errors?.map((entry) => entry.message || entry.code).filter(Boolean).join('; ');
            results.push({ article: item.article, ok: false, error: error || 'Ozon не обновил остаток' });
          }
        }
      }
      return results;
    },
    async readStocks(_warehouseId: string, items: PushItem[]): Promise<Map<string, number>> {
      const out = new Map<string, number>();
      for (const batch of chunk(items, 100)) {
        const data = await ozonPost<{
          items?: Array<{ offer_id?: string; stocks?: Array<{ type?: string; present?: number }> }>;
        }>(
          `${OZON_API_BASE_URL}/v4/product/info/stocks`,
          { filter: { offer_id: batch.map((item) => item.ref.offerId ?? item.mpArticle), visibility: 'ALL' }, limit: 100 },
          headers,
        );
        for (const item of data.items ?? []) {
          const offerId = item.offer_id?.trim();
          if (!offerId) continue;
          const fbs = item.stocks?.find((stock) => stock.type === 'fbs');
          out.set(normalizeArticle(offerId), fbs?.present ?? 0);
        }
      }
      return out;
    },
  };
}
