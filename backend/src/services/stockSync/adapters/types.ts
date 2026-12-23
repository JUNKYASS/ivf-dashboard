import type { MpRef, OrderLineSnapshot, PushItem, PushResult, WarehouseOption } from '../types';

export type FetchOrdersCtx = {
  lookbackDays: number;
  openOrderIds: string[];
};

export interface StockChannelAdapter {
  configured: boolean;
  listWarehouses(): Promise<WarehouseOption[]>;
  resolveRefs(mpArticles: string[]): Promise<Map<string, MpRef>>;
  fetchOrders(ctx: FetchOrdersCtx): Promise<OrderLineSnapshot[]>;
  pushStocks(warehouseId: string, items: PushItem[]): Promise<PushResult[]>;
  readStocks(warehouseId: string, items: PushItem[]): Promise<Map<string, number>>;
}
