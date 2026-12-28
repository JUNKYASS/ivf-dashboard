import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { MappingBlock } from '../components/MappingBlock';
import { MarketplaceApiBlock } from '../components/MarketplaceApiBlock';
import { OrdersSettingsBlock } from '../components/OrdersSettingsBlock';
import { StoreOrderCachesBlock } from '../components/StoreOrderCachesBlock';
import { ThresholdsBlock } from '../components/ThresholdsBlock';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { StockSyncSettingsBlock } from '../components/StockSyncSettingsBlock';
import { STORES } from '../stores/registry';
import type {
  AppConfig,
  MarketplaceApiPublicConfig,
  StoreId,
  WarehouseStockStatus,
} from '../types';
import {
  readStoredWarehouseStockEnabled,
  readStoredWarehouseStockStatus,
  storeWarehouseStockEnabled,
  storeWarehouseStockStatus,
} from '../utils/warehouseStockDisplay';

export function SettingsPage() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [apiConfig, setApiConfig] = useState<MarketplaceApiPublicConfig | null>(null);
  const [warehouseStockEnabled, setWarehouseStockEnabled] = useState(readStoredWarehouseStockEnabled);
  const [warehouseStatus, setWarehouseStatus] = useState<WarehouseStockStatus | null>(
    readStoredWarehouseStockStatus,
  );
  const [mappingFiles, setMappingFiles] = useState<Partial<Record<StoreId, File | null>>>({});
  const [mappingUploading, setMappingUploading] = useState<Partial<Record<StoreId, boolean>>>({});
  const [warehouseFile, setWarehouseFile] = useState<File | null>(null);
  const [warehouseUploading, setWarehouseUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    const data = await api.getConfig();
    setConfig(data);
    setWarehouseStockEnabled(data.warehouseStockEnabled);
    storeWarehouseStockEnabled(data.warehouseStockEnabled);
  }, []);

  const loadApiConfig = useCallback(async () => {
    const data = await api.getMarketplaceApiConfig();
    setApiConfig(data);
  }, []);

  const loadWarehouseStatus = useCallback(async () => {
    const data = await api.getWarehouseStockStatus();
    setWarehouseStatus(data);
    storeWarehouseStockStatus(data);
  }, []);

  useEffect(() => {
    void Promise.all([loadConfig(), loadApiConfig(), loadWarehouseStatus()]).catch((err: Error) =>
      setError(err.message),
    );
  }, [loadConfig, loadApiConfig, loadWarehouseStatus]);

  const handleMappingFileChange = async (storeId: StoreId, file: File | null) => {
    setMappingFiles((prev) => ({ ...prev, [storeId]: file }));
    if (!file) return;

    setMappingUploading((prev) => ({ ...prev, [storeId]: true }));
    setError(null);

    try {
      const data = await api.uploadMapping(storeId, file);
      setConfig(data);
      setMappingFiles((prev) => ({ ...prev, [storeId]: null }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки mapping-файла');
      setMappingFiles((prev) => ({ ...prev, [storeId]: null }));
    } finally {
      setMappingUploading((prev) => ({ ...prev, [storeId]: false }));
    }
  };

  const handleThresholdSave = async (storeId: StoreId, key: string, threshold: number, remain: number) => {
    const data = await api.saveThreshold(storeId, key, threshold, remain);
    setConfig(data);
  };

  const handleWarehouseStockEnabledChange = (enabled: boolean) => {
    if (!config) return;

    const previousEnabled = config.warehouseStockEnabled;
    setWarehouseStockEnabled(enabled);
    storeWarehouseStockEnabled(enabled);

    void api.saveWarehouseStockEnabled(enabled).then(
      (data) => setConfig(data),
      () => {
        setWarehouseStockEnabled(previousEnabled);
        storeWarehouseStockEnabled(previousEnabled);
        setError('Не удалось сохранить настройку склада');
      },
    );
  };

  const handleWarehouseFileChange = async (file: File | null) => {
    setWarehouseFile(file);
    if (!file) return;

    setWarehouseUploading(true);
    setError(null);

    try {
      const result = await api.uploadWarehouseStock(file);
      const nextStatus: WarehouseStockStatus = { exists: true, file: result.file };
      setWarehouseStatus(nextStatus);
      storeWarehouseStockStatus(nextStatus);
      setWarehouseFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки файла остатков');
      setWarehouseFile(null);
    } finally {
      setWarehouseUploading(false);
    }
  };

  if (!config || !apiConfig) {
    return (
      <div>
        <h1 className="page-title">Настройки</h1>
        {error ? <p className="text-error">{error}</p> : <div className="spinner" />}
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Настройки</h1>

      <StockSyncSettingsBlock />

      <OrdersSettingsBlock
        warehouseStockEnabled={warehouseStockEnabled}
        onWarehouseStockEnabledChange={handleWarehouseStockEnabledChange}
        warehouseStatus={warehouseStatus}
        warehouseFile={warehouseFile}
        warehouseUploading={warehouseUploading}
        onWarehouseFileChange={(file) => void handleWarehouseFileChange(file)}
      />

      {STORES.map((store) => {
        const storeConfig = config.stores[store.id];
        const storeApi = apiConfig.stores[store.id];

        return (
          <CollapsibleSection
            key={store.id}
            title={store.name}
            summary={store.settingsDescription}
            defaultOpen={store.id === 'ivf'}
          >
            <MappingBlock
              storeId={store.id}
              mappingFile={storeConfig.mappingFile}
              hasMapping={storeConfig.hasMapping}
              mappingSharedFromIvf={storeConfig.mappingSharedFromIvf}
              file={mappingFiles[store.id] ?? null}
              uploading={mappingUploading[store.id] ?? false}
              onFileChange={(file) => void handleMappingFileChange(store.id, file)}
            />

            <ThresholdsBlock
              thresholds={storeConfig.thresholds}
              galtexThreshold={storeConfig.galtexThreshold}
              onSave={(key, threshold, remain) =>
                handleThresholdSave(store.id, key, threshold, remain)
              }
            />

            <MarketplaceApiBlock
              storeId={store.id}
              config={storeApi}
              onConfigChange={setApiConfig}
            />

            <StoreOrderCachesBlock
              storeId={store.id}
              config={storeApi}
              onConfigChange={setApiConfig}
            />
          </CollapsibleSection>
        );
      })}

      {error && <p className="error-banner">{error}</p>}
    </div>
  );
}
