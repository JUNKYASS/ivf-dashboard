import axios from 'axios';
import { WB_API_BASE_URL, WB_CONTENT_API_BASE_URL } from '../../../constants';
import { normalizeArticle } from '../../mappingLookupService';
import { mapWbOrderStatus } from '../orderStatus';
import type { ChannelId, MpRef, OrderLineSnapshot, PushItem, PushResult, WarehouseOption } from '../types';
import type { FetchOrdersCtx, StockChannelAdapter } from './types';
import { chunk, createThrottle } from './throttle';

type WbCard = {
  vendorCode?: string;
  nmID?: number;
  sizes?: Array<{ chrtID?: number }>;
};

type WbOrder = {
  id?: number;
  article?: string;
  chrtId?: number;
  createdAt?: string;
};

export function createWbStockAdapter(channelId: ChannelId, apiToken: string): StockChannelAdapter {
  const headers = { Authorization: apiToken };
  const wait = createThrottle(220);
  const configured = Boolean(apiToken);

  async function wbGet<T>(url: string, params?: Record<string, unknown>): Promise<T> {
    await wait();
    const response = await axios.get<T>(url, { headers, params, timeout: 60_000 });
    return response.data;
  }

  async function wbPost<T>(url: string, body: unknown): Promise<T> {
    await wait();
    const response = await axios.post<T>(url, body, { headers, timeout: 60_000 });
    return response.data;
  }

  async function listOrders(dateFrom: number): Promise<WbOrder[]> {
    const collected: WbOrder[] = [];
    let next = 0;
    for (let page = 0; page < 20; page += 1) {
      const data = await wbGet<{ orders?: WbOrder[]; next?: number }>(`${WB_API_BASE_URL}/api/v3/orders`, {
        limit: 1000,
        next,
        dateFrom,
      });
      const orders = data.orders ?? [];
      collected.push(...orders);
      if (!data.next || orders.length === 0) break;
      next = data.next;
    }
    const fresh = await wbGet<{ orders?: WbOrder[] }>(`${WB_API_BASE_URL}/api/v3/orders/new`);
    const byId = new Map<number, WbOrder>();
    for (const order of [...collected, ...(fresh.orders ?? [])]) {
      if (order.id !== undefined) byId.set(order.id, order);
    }
    return [...byId.values()];
  }

  return {
    configured,
    async listWarehouses(): Promise<WarehouseOption[]> {
      const data = await wbGet<Array<{ id?: number; name?: string }>>(`${WB_API_BASE_URL}/api/v3/warehouses`);
      return (data ?? [])
        .filter((warehouse) => warehouse.id)
        .map((warehouse) => ({
          id: String(warehouse.id),
          name: warehouse.name?.trim() || String(warehouse.id),
        }));
    },
    async resolveRefs(mpArticles: string[]): Promise<Map<string, MpRef>> {
      const wanted = new Set(mpArticles.map(normalizeArticle));
      const found = new Map<string, MpRef>();
      let cursor: Record<string, unknown> = { limit: 100 };
      for (let page = 0; page < 80; page += 1) {
        const data = await wbPost<{
          cards?: WbCard[];
          cursor?: { updatedAt?: string; nmID?: number };
        }>(`${WB_CONTENT_API_BASE_URL}/content/v2/get/cards/list`, {
          settings: { cursor, filter: { withPhoto: -1 } },
        });
        const cards = data.cards ?? [];
        for (const card of cards) {
          const vendorCode = card.vendorCode?.trim();
          const chrtId = card.sizes?.[0]?.chrtID;
          if (!vendorCode || !chrtId) continue;
          const key = normalizeArticle(vendorCode);
          if (wanted.has(key)) found.set(key, { chrtId, nmId: card.nmID, offerId: vendorCode });
        }
        if (cards.length < 100 || found.size === wanted.size) break;
        if (!data.cursor?.updatedAt || data.cursor.nmID === undefined) break;
        cursor = { limit: 100, updatedAt: data.cursor.updatedAt, nmID: data.cursor.nmID };
      }
      return found;
    },
    async fetchOrders(ctx: FetchOrdersCtx): Promise<OrderLineSnapshot[]> {
      const dateFrom = Math.floor((Date.now() - ctx.lookbackDays * 864e5) / 1000);
      const orders = await listOrders(dateFrom);
      const ids = [
        ...new Set([
          ...orders.map((order) => order.id).filter((id): id is number => id !== undefined),
          ...ctx.openOrderIds.map((id) => Number(id)).filter((id) => Number.isFinite(id)),
        ]),
      ];
      const statuses = new Map<number, { supplierStatus?: string; wbStatus?: string }>();
      for (const batch of chunk(ids, 1000)) {
        if (batch.length === 0) continue;
        const data = await wbPost<{ orders?: Array<{ id?: number; supplierStatus?: string; wbStatus?: string }> }>(
          `${WB_API_BASE_URL}/api/v3/orders/status`,
          { orders: batch },
        );
        for (const row of data.orders ?? []) {
          if (row.id !== undefined) statuses.set(row.id, row);
        }
      }

      const lines: OrderLineSnapshot[] = [];
      for (const order of orders) {
        if (order.id === undefined) continue;
        const article = order.article?.trim();
        if (!article) continue;
        const status = statuses.get(order.id);
        const mapped = mapWbOrderStatus(status?.supplierStatus, status?.wbStatus);
        lines.push({
          channelId,
          orderId: String(order.id),
          lineKey: String(order.chrtId ?? article),
          mpArticle: article,
          qty: 1,
          state: mapped.state,
          mpStatus: `${status?.supplierStatus ?? ''}/${status?.wbStatus ?? ''}`,
          createdAtMp: order.createdAt ?? null,
          warning: mapped.warning,
        });
      }
      return lines;
    },
    async pushStocks(warehouseId: string, items: PushItem[]): Promise<PushResult[]> {
      const results: PushResult[] = [];
      for (const batch of chunk(items, 1000)) {
        const stocks = batch
          .filter((item) => item.ref.chrtId)
          .map((item) => ({ chrtId: item.ref.chrtId, amount: item.qty }));
        if (stocks.length === 0) {
          results.push(...batch.map((item) => ({ article: item.article, ok: false, error: 'Нет chrtId' })));
          continue;
        }
        await wait();
        await axios.put(`${WB_API_BASE_URL}/api/v3/stocks/${warehouseId}`, { stocks }, { headers, timeout: 60_000 });
        // PUT отвечает 204 сразу, чтение остатка отстаёт на несколько секунд.
        let read = await this.readStocks(warehouseId, batch);
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const matched = batch.every((item) => read.get(item.article) === item.qty);
          if (matched) break;
          await new Promise((resolve) => setTimeout(resolve, 800));
          read = await this.readStocks(warehouseId, batch);
        }
        for (const item of batch) {
          const actual = read.get(item.article);
          if (actual === item.qty) results.push({ article: item.article, ok: true });
          else {
            results.push({
              article: item.article,
              ok: false,
              error: `WB не подтвердил остаток: отправили ${item.qty}, прочитали ${actual ?? 'нет'}`,
            });
          }
        }
      }
      return results;
    },
    async readStocks(warehouseId: string, items: PushItem[]): Promise<Map<string, number>> {
      const out = new Map<string, number>();
      const byChrt = new Map(items.filter((item) => item.ref.chrtId).map((item) => [item.ref.chrtId!, item.article]));
      for (const batch of chunk([...byChrt.keys()], 1000)) {
        const data = await wbPost<{ stocks?: Array<{ chrtId?: number; amount?: number }> }>(
          `${WB_API_BASE_URL}/api/v3/stocks/${warehouseId}`,
          { chrtIds: batch },
        );
        for (const row of data.stocks ?? []) {
          if (row.chrtId === undefined) continue;
          const article = byChrt.get(row.chrtId);
          if (article) out.set(article, row.amount ?? 0);
        }
      }
      return out;
    },
  };
}
