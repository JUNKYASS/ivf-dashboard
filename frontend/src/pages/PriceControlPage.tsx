import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { FileUploadField } from '../components/FileUploadField';
import { STORES } from '../stores/registry';
import type { PriceControlResponse, PriceControlRow, PriceControlStatus, StoreId } from '../types';
import { copyToClipboard } from '../utils/copyToClipboard';

type MarketplaceId = 'ozon' | 'wb' | 'ym';

const MARKETPLACES: { id: MarketplaceId; label: string; enabled: boolean }[] = [
  { id: 'ozon', label: 'Ozon', enabled: true },
  { id: 'wb', label: 'Wildberries', enabled: true },
  { id: 'ym', label: 'Яндекс Маркет', enabled: true },
];

const STATUS_FILTERS: { id: PriceControlStatus; label: string; countKey: keyof PriceControlResponse['counts'] }[] = [
  { id: 'low', label: 'Занижена', countKey: 'low' },
  { id: 'high', label: 'Завышена', countKey: 'high' },
  { id: 'no_limit', label: 'Нет ограничения', countKey: 'noLimit' },
];

const moneyFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatMoney(value: number | null): string {
  if (value === null) return '—';
  return moneyFormat.format(value);
}

function truncateName(name: string): string {
  if (name.length <= 30) return name;
  return `${name.slice(0, 30)}...`;
}

function formatDeviation(row: PriceControlRow): string {
  if (row.deviationRub === null || row.deviationPercent === null) return '—';
  return `${moneyFormat.format(row.deviationRub)} (${percentFormat.format(row.deviationPercent)}%)`;
}

function statusLabel(status: PriceControlStatus): string {
  return STATUS_FILTERS.find((item) => item.id === status)?.label ?? status;
}

export function PriceControlPage() {
  const [storeId, setStoreId] = useState<StoreId>('ivf');
  const [marketplace, setMarketplace] = useState<MarketplaceId>('ozon');
  const [minPriceFile, setMinPriceFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PriceControlResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<PriceControlStatus | null>(null);

  const selectStore = (next: StoreId) => {
    if (next === storeId || loading) return;
    setStoreId(next);
    setResult(null);
    setError(null);
    setStatusFilter(null);
  };

  const selectMarketplace = (next: MarketplaceId) => {
    if (next === marketplace || loading) return;
    setMarketplace(next);
    setResult(null);
    setError(null);
    setStatusFilter(null);
  };

  const analyze = async () => {
    setLoading(true);
    setError(null);
    setStatusFilter(null);
    try {
      const data = await api.analyzePrices(storeId, marketplace, minPriceFile ?? undefined);
      setResult(data);
    } catch (reason) {
      setResult(null);
      setError(reason instanceof Error ? reason.message : 'Не удалось проанализировать цены');
    } finally {
      setLoading(false);
    }
  };

  const visibleRows = result
    ? result.rows.filter((row) => statusFilter === null || row.status === statusFilter)
    : [];

  return (
    <div className="price-control-page">
      <h1 className="page-title">Контроль цен</h1>

      <section className="section clay-card orders-actions">
        <div className="orders-filter-rows">
          <div className="orders-catalog-filters" role="group" aria-label="Кабинет">
            {STORES.map((store) => (
              <button
                key={store.id}
                type="button"
                className={`clay-btn clay-btn-secondary${storeId === store.id ? ' is-active' : ''}`}
                aria-pressed={storeId === store.id}
                disabled={loading}
                onClick={() => selectStore(store.id)}
              >
                {store.name}
              </button>
            ))}
          </div>
          <div className="orders-catalog-filters" role="group" aria-label="Маркетплейс">
            {MARKETPLACES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`clay-btn clay-btn-secondary${item.id === marketplace ? ' is-active' : ''}`}
                aria-pressed={item.id === marketplace}
                disabled={!item.enabled || loading}
                onClick={() => {
                  if (item.enabled) selectMarketplace(item.id);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        {marketplace === 'wb' && (
          <FileUploadField
            file={minPriceFile}
            onChange={setMinPriceFile}
            placeholder="Цены WB"
          />
        )}
        <button
          type="button"
          className="clay-btn"
          disabled={loading || (marketplace === 'wb' && !minPriceFile)}
          onClick={() => void analyze()}
        >
          {loading ? 'Считаем...' : 'Анализ цен'}
        </button>
      </section>

      {error && <p className="error-banner">{error}</p>}

      {result && (
        <section className="section">
          <div className="price-control-summary">
            <p className="price-control-total">Проверено {result.totalInSale}</p>
            <div className="orders-catalog-filters" role="group" aria-label="Фильтр по статусу">
              {STATUS_FILTERS.map((filter) => {
                const active = statusFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    className={`clay-btn clay-btn-secondary${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setStatusFilter(active ? null : filter.id)}
                  >
                    {filter.label} {result.counts[filter.countKey]}
                  </button>
                );
              })}
            </div>
          </div>

          {visibleRows.length === 0 ? (
            <section className="section clay-card">
              <p className="empty-state">
                {result.rows.length === 0 ? 'Все цены в коридоре' : 'В этой группе пусто'}
              </p>
            </section>
          ) : (
            <div className="clay-card price-control-results">
              <div className="orders-table-wrap">
                <table className="orders-table price-control-table">
                  <thead>
                    <tr>
                      <th>Товар</th>
                      <th>Предельная</th>
                      <th>Ограничение</th>
                      <th>Отклонение</th>
                      <th>Статус</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <PriceRow key={row.offerId} row={row} />
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="orders-mobile-list price-control-cards">
                {visibleRows.map((row) => (
                  <li key={row.offerId} className={`orders-mobile-card price-row-${row.status}`}>
                    <div className="price-control-card-head">
                      <ProductCell row={row} />
                      <span className={`price-status price-status-${row.status}`}>{statusLabel(row.status)}</span>
                    </div>
                    <dl className="price-control-card-grid">
                      <div>
                        <dt>Предельная</dt>
                        <dd>{formatMoney(row.price)}</dd>
                      </div>
                      <div>
                        <dt>Ограничение</dt>
                        <dd>{formatMoney(row.minPrice)}</dd>
                      </div>
                      <div>
                        <dt>Отклонение</dt>
                        <dd>{formatDeviation(row)}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function ProductCell({ row }: { row: PriceControlRow }) {
  const name = row.name?.trim() || null;
  return (
    <div className="price-product">
      <div className="price-product-offer">
        <span className="order-article-code">{row.offerId}</span>
        <CopyOfferButton offerId={row.offerId} />
      </div>
      {(name || row.sku != null) && (
        <div className="price-product-meta">
          {name && (
            <span className="price-product-name" title={name}>
              {truncateName(name)}
            </span>
          )}
          {row.sku != null && <span className="price-product-sku">SKU {row.sku}</span>}
        </div>
      )}
    </div>
  );
}

function CopyOfferButton({ offerId }: { offerId: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const copy = async () => {
    try {
      await copyToClipboard(offerId);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      className={`price-copy-btn${copied ? ' is-copied' : ''}`}
      aria-label={copied ? 'Артикул скопирован' : `Скопировать артикул ${offerId}`}
      title={copied ? 'Скопировано' : 'Скопировать артикул'}
      onClick={() => void copy()}
    >
      {copied ? <CopyCheckIcon /> : <CopyIcon />}
    </button>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M10.5 5.5V3.8A1.3 1.3 0 0 0 9.2 2.5H3.8A1.3 1.3 0 0 0 2.5 3.8v5.4A1.3 1.3 0 0 0 3.8 10.5H5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function CopyCheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PriceRow({ row }: { row: PriceControlRow }) {
  return (
    <tr className={`price-row-${row.status}`}>
      <td>
        <ProductCell row={row} />
      </td>
      <td className="price-num">{formatMoney(row.price)}</td>
      <td className="price-num">{formatMoney(row.minPrice)}</td>
      <td className="price-num">{formatDeviation(row)}</td>
      <td className={`price-status price-status-${row.status}`}>{statusLabel(row.status)}</td>
    </tr>
  );
}
