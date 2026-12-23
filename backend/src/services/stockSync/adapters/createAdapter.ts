import { getStoreCredentials } from '../../marketplaceEnvService';
import { getChannel } from '../channels';
import type { ChannelId } from '../types';
import { createOzonStockAdapter } from './ozonStockAdapter';
import { createWbStockAdapter } from './wbStockAdapter';
import { createYmStockAdapter } from './ymStockAdapter';
import type { StockChannelAdapter } from './types';

export function createAdapter(channelId: ChannelId): StockChannelAdapter {
  const channel = getChannel(channelId);
  const credentials = getStoreCredentials(channel.storeId);
  if (channel.marketplace === 'ozon') {
    return createOzonStockAdapter(channelId, credentials.ozonClientId, credentials.ozonApiKey);
  }
  if (channel.marketplace === 'wb') {
    return createWbStockAdapter(channelId, credentials.wbApiToken);
  }
  return createYmStockAdapter(channelId, credentials.ymApiToken);
}
