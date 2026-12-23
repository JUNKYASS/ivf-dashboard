import type { StoreId } from '../../stores/registry';

export type StockMarketplace = 'ozon' | 'wb' | 'ym';
export type ChannelId = `${StoreId}:${StockMarketplace}`;
export type OrderState = 'active' | 'shipped' | 'cancelled';
export type CardStatus = 'ok' | 'missing';
export type SyncTrigger = 'auto' | 'manual' | 'webhook' | 'count';

export type MpRef = {
  offerId?: string;
  chrtId?: number;
  nmId?: number;
};

export type StockChannel = {
  id: ChannelId;
  storeId: StoreId;
  marketplace: StockMarketplace;
  label: string;
};

export type OrderLineSnapshot = {
  channelId: ChannelId;
  orderId: string;
  lineKey: string;
  mpArticle: string;
  qty: number;
  state: OrderState;
  mpStatus: string;
  createdAtMp: string | null;
  warning?: string;
};

export type PushItem = {
  article: string;
  mpArticle: string;
  ref: MpRef;
  qty: number;
};

export type PushResult = {
  article: string;
  ok: boolean;
  error?: string;
};

export type WarehouseOption = {
  id: string;
  name: string;
};
