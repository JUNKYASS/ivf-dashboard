import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { STORES } from '../stores/registry';
import type { StoreId } from '../types';

type Marketplace = 'ozon' | 'wb' | 'ym';
type StickersScope = 'all' | 'unprinted';
type LoadingKey = string | null;

const MARKETPLACE_LABELS: Record<Marketplace, string> = {
  ozon: 'Ozon',
  wb: 'Wildberries',
  ym: 'Яндекс Маркет',
};

const MARKETPLACES: Marketplace[] = ['ozon', 'wb', 'ym'];

const CABINET_SUMMARY = MARKETPLACES.map((m) => MARKETPLACE_LABELS[m]).join(' · ');

export function StickersPage() {
  const [loading, setLoading] = useState<LoadingKey>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const handleGenerate = async (
    marketplace: Marketplace,
    scope: StickersScope,
    storeId: StoreId | 'all',
  ) => {
    const loadingKey = `${storeId}-${marketplace}-${scope}`;
    setLoading(loadingKey);
    setError(null);
    setStatus(null);

    try {
      const result = await api.generateStickers(marketplace, { scope, storeId });
      const scopePart = scope === 'unprinted' ? ' (нераспечатанные)' : '';
      const storeLabel = storeId === 'all' ? 'все кабинеты' : storeId.toUpperCase();
      const skippedPart =
        result.skipped.length > 0 ? ` · пропущено ${result.skipped.length}` : '';
      setStatus(
        `Скачано ${result.count} этикеток ${MARKETPLACE_LABELS[marketplace]} · ${storeLabel}${scopePart}${skippedPart}`,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Ошибка генерации этикеток';
      setError(
        /aborted|timeout/i.test(message) ? 'Превышено время ожидания (3 мин)' : message,
      );
    } finally {
      setLoading(null);
    }
  };

  const renderActions = (marketplace: Marketplace, storeId: StoreId | 'all') => (
    <section key={`${storeId}-${marketplace}`} className="stickers-marketplace-block">
      <h3 className="stickers-marketplace-subtitle">{MARKETPLACE_LABELS[marketplace]}</h3>
      <div className="stickers-actions">
        <button
          type="button"
          className="clay-btn"
          disabled={loading !== null}
          onClick={() => void handleGenerate(marketplace, 'all', storeId)}
        >
          {loading === `${storeId}-${marketplace}-all` ? 'Формирование...' : 'Все этикетки'}
        </button>
        <button
          type="button"
          className="clay-btn clay-btn-secondary"
          disabled={loading !== null}
          onClick={() => void handleGenerate(marketplace, 'unprinted', storeId)}
        >
          {loading === `${storeId}-${marketplace}-unprinted`
            ? 'Формирование...'
            : 'Нераспечатанные'}
        </button>
      </div>
    </section>
  );

  const renderCabinetContent = (storeId: StoreId | 'all') =>
    MARKETPLACES.map((marketplace) => renderActions(marketplace, storeId));

  return (
    <div>
      <h1 className="page-title">Генерация стикеров</h1>

      <CollapsibleSection title="IVANOVOFABRIC + ТВОЙКРОЙ" summary={CABINET_SUMMARY} defaultOpen>
        {renderCabinetContent('all')}
      </CollapsibleSection>

      {STORES.map((store) => (
        <CollapsibleSection
          key={store.id}
          title={store.name}
          summary={CABINET_SUMMARY}
          defaultOpen={false}
        >
          {renderCabinetContent(store.id)}
        </CollapsibleSection>
      ))}

      <p className="stickers-hint">
        ТК: пунктирная линия над логотипом; IVF: сплoshная. Ключи API — в{' '}
        <Link to="/settings">Настройках</Link>. Нераспечатанные учитывают только скачивания из
        этого приложения, отдельно по каждому кабинету.
      </p>

      {error && <p className="error-banner">{error}</p>}
      {status && <p className="marketplace-status marketplace-status-success">{status}</p>}
    </div>
  );
}
