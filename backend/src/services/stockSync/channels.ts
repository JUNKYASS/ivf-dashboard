import { STORES, getStoreDefinition, type StoreId } from '../../stores/registry';
import { toLogicalMarketplaceArticle } from '../../stores/articleLogic';
import type { ChannelId, StockChannel, StockMarketplace } from './types';

const MARKETPLACES: StockMarketplace[] = ['ozon', 'wb', 'ym'];

const MARKETPLACE_LABEL: Record<StockMarketplace, string> = {
  ozon: 'Ozon',
  wb: 'WB',
  ym: 'ЯМ',
};

export const STOCK_CHANNELS: StockChannel[] = STORES.flatMap((store) =>
  MARKETPLACES.map((marketplace) => ({
    id: `${store.id}:${marketplace}` as ChannelId,
    storeId: store.id,
    marketplace,
    label: `${store.shortLabel} ${MARKETPLACE_LABEL[marketplace]}`,
  })),
);

export function isChannelId(value: string): value is ChannelId {
  return STOCK_CHANNELS.some((channel) => channel.id === value);
}

export function getChannel(channelId: ChannelId): StockChannel {
  const channel = STOCK_CHANNELS.find((item) => item.id === channelId);
  if (!channel) throw new Error(`Неизвестная витрина: ${channelId}`);
  return channel;
}

/** Артикул на витрине: префикс кабинета + артикул пула. */
export function toChannelArticle(poolArticle: string, storeId: StoreId): string {
  const prefix = getStoreDefinition(storeId).marketplaceArticlePrefix;
  return `${prefix}${poolArticle.trim()}`;
}

export function toPoolArticle(mpArticle: string, storeId: StoreId): string {
  return toLogicalMarketplaceArticle(mpArticle, storeId).trim();
}
