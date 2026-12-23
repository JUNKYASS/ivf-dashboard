import { useCallback, useEffect, useState } from 'react';
import { stockSyncApi } from '../api/client';
import { copyToClipboard } from '../utils/copyToClipboard';
import { CollapsibleSection } from './CollapsibleSection';
import type { StockSyncSettingsView } from '../types';

export function StockSyncSettingsBlock() {
  const [settings, setSettings] = useState<StockSyncSettingsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setSettings(await stockSyncApi.settings());
  }, []);

  useEffect(() => {
    void load().catch((err: Error) => setError(err.message));
  }, [load]);

  const save = async (patch: Parameters<typeof stockSyncApi.saveSettings>[0]) => {
    setSaving(true);
    setError(null);
    try {
      setSettings(await stockSyncApi.saveSettings(patch));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <CollapsibleSection title="Остатки на витринах" summary="Склады, автосинхронизация, вебхуки" defaultOpen>
        {error ? <p className="text-error">{error}</p> : <div className="spinner" />}
      </CollapsibleSection>
    );
  }

  return (
    <CollapsibleSection title="Остатки на витринах" summary="Склады, автосинхронизация, вебхуки" defaultOpen>
      <div className="stock-settings">
        <label className="toggle-field">
          <input
            type="checkbox"
            className="toggle-input"
            checked={settings.autoEnabled}
            disabled={saving}
            onChange={(event) => void save({ autoEnabled: event.target.checked })}
          />
          <span className="toggle-switch" aria-hidden />
          <span className="toggle-label">Автоопрос</span>
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            className="toggle-input"
            checked={settings.publishEnabled}
            disabled={saving}
            onChange={(event) => void save({ publishEnabled: event.target.checked })}
          />
          <span className="toggle-switch" aria-hidden />
          <span className="toggle-label">Публиковать на маркетплейсы</span>
        </label>
        <div className="field stock-settings-field">
          <label htmlFor="stock-interval">Интервал, мин</label>
          <input
            id="stock-interval"
            className="clay-input"
            type="number"
            min={1}
            defaultValue={settings.intervalMin}
            onBlur={(event) => void save({ intervalMin: Number(event.target.value) })}
          />
        </div>
        <div className="field stock-settings-field">
          <label htmlFor="stock-buffer">Глобальный запас</label>
          <input
            id="stock-buffer"
            className="clay-input"
            type="number"
            min={0}
            defaultValue={settings.defaultBuffer}
            onBlur={(event) => void save({ defaultBuffer: Number(event.target.value) })}
          />
        </div>
        {!settings.publishEnabled && (
          <p className="section-hint">Публикация выключена: цикл считает остатки и пишет журнал, на витрины не отправляет.</p>
        )}

        <h3>Склады</h3>
        <p className="section-hint">
          ЯМ: учитываются только FBS-заказы. Если товар виден в DBS, его продажи не спишут общий остаток.
        </p>
        <div className="stock-warehouse-grid">
          {settings.channels.map((channel) => (
            <div key={channel.id} className="field">
              <label htmlFor={`stock-wh-${channel.id}`}>{channel.label}</label>
              {!channel.configured ? (
                <span className="section-hint">Не настроены ключи</span>
              ) : channel.error ? (
                <span className="text-error">{channel.error}</span>
              ) : channel.warehouses.length === 1 ? (
                <span>{channel.warehouses[0].name}</span>
              ) : (
                <select
                  id={`stock-wh-${channel.id}`}
                  className="clay-input"
                  value={channel.warehouseId ?? ''}
                  onChange={(event) => {
                    void stockSyncApi.saveWarehouse(channel.id, event.target.value).then(setSettings, (err: Error) =>
                      setError(err.message),
                    );
                  }}
                >
                  <option value="">Не выбран</option>
                  {channel.warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>

        <h3>Вебхуки</h3>
        <p className="section-hint">Вставьте URL в кабинете Ozon и Яндекс Маркета. Тело уведомления не используется, цикл сам заберёт заказы.</p>
        {(['ozon', 'ym'] as const).map((key) => (
          <div key={key} className="stock-webhook-row">
            <code>{settings.webhookUrls[key]}</code>
            <button type="button" className="clay-btn clay-btn-secondary" onClick={() => void copyToClipboard(settings.webhookUrls[key])}>
              Копировать
            </button>
          </div>
        ))}
        <button type="button" className="clay-btn clay-btn-secondary" disabled={saving} onClick={() => void save({ rotateSecret: true })}>
          Перевыпустить секрет
        </button>
        {error && <p className="error-banner">{error}</p>}
      </div>
    </CollapsibleSection>
  );
}
