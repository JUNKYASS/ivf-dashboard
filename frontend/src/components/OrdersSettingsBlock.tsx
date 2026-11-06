import type { WarehouseStockStatus } from '../types';
import { FileUploadField } from './FileUploadField';
import { CollapsibleSection } from './CollapsibleSection';
import { getWarehouseStockDisplayName, getWarehouseStockMetaLine } from '../utils/warehouseStockDisplay';

type Props = {
  warehouseStockEnabled: boolean;
  onWarehouseStockEnabledChange: (enabled: boolean) => void;
  warehouseStatus: WarehouseStockStatus | null;
  warehouseFile: File | null;
  warehouseUploading: boolean;
  onWarehouseFileChange: (file: File | null) => void;
};

function WarehouseStockStatusLine({ status }: { status: WarehouseStockStatus | null }) {
  if (status?.exists) return null;

  return (
    <p className="warehouse-stock-status">
      Файл остатков не загружен — колонка «Наш склад» будет 0
    </p>
  );
}

function buildSummary(
  warehouseStockEnabled: boolean,
  warehouseStatus: WarehouseStockStatus | null,
): string {
  if (!warehouseStockEnabled) {
    return 'Склад: выкл';
  }

  const entryCount = warehouseStatus?.file?.entryCount;
  return entryCount !== undefined ? `Склад: вкл · ${entryCount} поз.` : 'Склад: вкл';
}

export function OrdersSettingsBlock({
  warehouseStockEnabled,
  onWarehouseStockEnabledChange,
  warehouseStatus,
  warehouseFile,
  warehouseUploading,
  onWarehouseFileChange,
}: Props) {
  return (
    <CollapsibleSection
      title="Настройки склада"
      summary={buildSummary(warehouseStockEnabled, warehouseStatus)}
    >
      <label className="toggle-field">
        <input
          type="checkbox"
          className="toggle-input"
          checked={warehouseStockEnabled}
          onChange={(e) => onWarehouseStockEnabledChange(e.target.checked)}
        />
        <span className="toggle-switch" aria-hidden />
        <span className="toggle-label">Учитывать остатки нашего склада</span>
      </label>

      {warehouseStockEnabled && (
        <div className="orders-settings-warehouse">
          <p className="section-hint">
            Excel: колонка 1 — артикул маркетплейса, колонка 2 — количество на складе
          </p>
          <FileUploadField
            file={warehouseFile}
            onChange={onWarehouseFileChange}
            placeholder="Загрузить остатки нашего склада"
            loadedFileName={getWarehouseStockDisplayName(warehouseStatus)}
            loadedFileMeta={getWarehouseStockMetaLine(warehouseStatus)}
          />
          {warehouseUploading && <p className="warehouse-stock-uploading">Загрузка файла...</p>}
          <WarehouseStockStatusLine status={warehouseStatus} />
        </div>
      )}
    </CollapsibleSection>
  );
}
