import type { StockSyncChannelMeta, StoreId } from '../types';

const STORE_ORDER: StoreId[] = ['ivf', 'tk'];

const STORE_LABEL: Record<StoreId, string> = {
  ivf: 'IVF',
  tk: 'ТК',
};

const MARKETPLACE_LABEL: Record<StockSyncChannelMeta['marketplace'], string> = {
  ozon: 'Ozon',
  wb: 'WB',
  ym: 'ЯМ',
};

export type StockStoreGroup = {
  storeId: StoreId;
  label: string;
  channels: StockSyncChannelMeta[];
};

export function marketplaceShortLabel(marketplace: StockSyncChannelMeta['marketplace']): string {
  return MARKETPLACE_LABEL[marketplace];
}

export function groupStockChannelsByStore(channels: StockSyncChannelMeta[]): StockStoreGroup[] {
  return STORE_ORDER.map((storeId) => ({
    storeId,
    label: STORE_LABEL[storeId],
    channels: channels.filter((channel) => channel.storeId === storeId),
  })).filter((group) => group.channels.length > 0);
}
