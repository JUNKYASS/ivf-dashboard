import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type {
  MarketplaceApiPublicConfig,
  MarketplaceApiStoreSlice,
  OzonProductCacheStatus,
  StoreId,
  WbTitlesCacheStatus,
  YmProductCacheStatus,
} from '../types';
import { CollapsibleSection } from './CollapsibleSection';

type Props = {
  storeId: StoreId;
  config: MarketplaceApiStoreSlice | null;
  onConfigChange: (config: MarketplaceApiPublicConfig) => void;
};

function formatCacheDate(iso: string | null): string {
  if (!iso) return 'не обновлялся';
  return new Date(iso).toLocaleString('ru-RU');
}

export function StoreOrderCachesBlock({ storeId, config, onConfigChange }: Props) {
  const [syncingTitles, setSyncingTitles] = useState(false);
  const [titlesCache, setTitlesCache] = useState<WbTitlesCacheStatus | null>(
    config?.wbTitlesCache ?? null,
  );
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncingOzonProducts, setSyncingOzonProducts] = useState(false);
  const [ozonProductCache, setOzonProductCache] = useState<OzonProductCacheStatus | null>(
    config?.ozonProductCache ?? null,
  );
  const [ozonSyncMessage, setOzonSyncMessage] = useState<string | null>(null);
  const [syncingYmProducts, setSyncingYmProducts] = useState(false);
  const [ymProductCache, setYmProductCache] = useState<YmProductCacheStatus | null>(
    config?.ymProductCache ?? null,
  );
  const [ymSyncMessage, setYmSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    if (config?.wbTitlesCache) setTitlesCache(config.wbTitlesCache);
  }, [config?.wbTitlesCache]);

  useEffect(() => {
    if (config?.ozonProductCache) setOzonProductCache(config.ozonProductCache);
  }, [config?.ozonProductCache]);

  useEffect(() => {
    if (config?.ymProductCache) setYmProductCache(config.ymProductCache);
  }, [config?.ymProductCache]);

  const handleSyncTitles = async () => {
    setSyncingTitles(true);
    setSyncMessage(null);
    try {
      const status = await api.syncWbTitlesCache(storeId);
      setTitlesCache(status);
      setSyncMessage(`Кэш обновлён: ${status.count} товаров`);
      const full = await api.getMarketplaceApiConfig();
      onConfigChange(full);
    } catch (error) {
      setSyncMessage(error instanceof Error ? error.message : 'Ошибка синхронизации');
    } finally {
      setSyncingTitles(false);
    }
  };

  const handleSyncOzonProducts = async () => {
    setSyncingOzonProducts(true);
    setOzonSyncMessage(null);
    try {
      const status = await api.syncOzonProductCache(storeId);
      setOzonProductCache(status);
      setOzonSyncMessage(`Кэш обновлён: ${status.count} фото`);
      const full = await api.getMarketplaceApiConfig();
      onConfigChange(full);
    } catch (error) {
      setOzonSyncMessage(error instanceof Error ? error.message : 'Ошибка синхронизации');
    } finally {
      setSyncingOzonProducts(false);
    }
  };

  const handleSyncYmProducts = async () => {
    setSyncingYmProducts(true);
    setYmSyncMessage(null);
    try {
      const status = await api.syncYmProductCache(storeId);
      setYmProductCache(status);
      setYmSyncMessage(`Кэш обновлён: ${status.count} фото`);
      const full = await api.getMarketplaceApiConfig();
      onConfigChange(full);
    } catch (error) {
      setYmSyncMessage(error instanceof Error ? error.message : 'Ошибка синхронизации');
    } finally {
      setSyncingYmProducts(false);
    }
  };

  return (
    <CollapsibleSection title="Кэши для заказов" summary="WB / Ozon / YM">
      <h3 className="orders-settings-subtitle">Кэш товаров WB</h3>
      <div className="wb-titles-cache-block wb-titles-cache-block-nested">
        <p className="wb-titles-cache-meta">
          {titlesCache?.count ?? 0} товаров, {formatCacheDate(titlesCache?.updatedAt ?? null)}
        </p>
        <button
          type="button"
          className="clay-btn clay-btn-secondary"
          disabled={syncingTitles || !config?.wb.apiTokenConfigured}
          onClick={() => void handleSyncTitles()}
        >
          {syncingTitles ? 'Синхронизация...' : 'Обновить кэш WB'}
        </button>
        {syncMessage && <span className="wb-titles-cache-message">{syncMessage}</span>}
      </div>

      <div className="orders-settings-divider" />

      <h3 className="orders-settings-subtitle">Кэш товаров Ozon</h3>
      <div className="wb-titles-cache-block wb-titles-cache-block-nested">
        <p className="wb-titles-cache-meta">
          {ozonProductCache?.count ?? 0} фото, {formatCacheDate(ozonProductCache?.updatedAt ?? null)}
        </p>
        <button
          type="button"
          className="clay-btn clay-btn-secondary"
          disabled={
            syncingOzonProducts ||
            !config?.ozon.clientIdConfigured ||
            !config?.ozon.apiKeyConfigured
          }
          onClick={() => void handleSyncOzonProducts()}
        >
          {syncingOzonProducts ? 'Синхронизация...' : 'Обновить кэш Ozon'}
        </button>
        {ozonSyncMessage && <span className="wb-titles-cache-message">{ozonSyncMessage}</span>}
      </div>

      <div className="orders-settings-divider" />

      <h3 className="orders-settings-subtitle">Кэш товаров Яндекс Маркет</h3>
      <div className="wb-titles-cache-block wb-titles-cache-block-nested">
        <p className="wb-titles-cache-meta">
          {ymProductCache?.count ?? 0} фото, {formatCacheDate(ymProductCache?.updatedAt ?? null)}
        </p>
        <button
          type="button"
          className="clay-btn clay-btn-secondary"
          disabled={syncingYmProducts || !config?.ym.apiTokenConfigured}
          onClick={() => void handleSyncYmProducts()}
        >
          {syncingYmProducts ? 'Синхронизация...' : 'Обновить кэш Яндекс Маркет'}
        </button>
        {ymSyncMessage && <span className="wb-titles-cache-message">{ymSyncMessage}</span>}
      </div>
    </CollapsibleSection>
  );
}
