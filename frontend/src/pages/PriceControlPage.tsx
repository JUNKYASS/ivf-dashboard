import { useEffect, useRef, useState } from 'react';
import { api, fetchOzonPriceBoost } from '../api/client';
import { FileUploadField } from '../components/FileUploadField';
import { STORES } from '../stores/registry';
import type {
  PriceControlBoostPatch,
  PriceControlBoostRequestRow,
  PriceControlResponse,
  PriceControlRow,
  PriceControlStatus,
  StoreId,
} from '../types';
import { copyToClipboard } from '../utils/copyToClipboard';

type MarketplaceId = 'ozon' | 'wb' | 'ym';

const MEDIAN_WATCH_MARKETPLACES = new Set<MarketplaceId>(['ozon', 'wb', 'ym']);

function supportsMedianWatch(marketplace: MarketplaceId): boolean {
  return MEDIAN_WATCH_MARKETPLACES.has(marketplace);
}

const MARKETPLACES: { id: MarketplaceId; label: string; enabled: boolean }[] = [
  { id: 'ozon', label: 'Ozon', enabled: true },
  { id: 'wb', label: 'Wildberries', enabled: true },
  { id: 'ym', label: 'Яндекс Маркет', enabled: true },
];

type PriceListFilter = Exclude<PriceControlStatus, 'ok'> | 'boost_raise' | 'median_watch';

const MEDIAN_FILTER: { id: 'median_watch'; label: string } = {
  id: 'median_watch',
  label: 'Ждут медиану',
};

const STATUS_FILTERS: { id: Exclude<PriceListFilter, 'boost_raise' | 'raise'>; label: string }[] = [
  { id: 'low', label: 'Занижена' },
  { id: 'high', label: 'Завышена' },
  { id: 'no_limit', label: 'Нет ограничения' },
];

const STATUS_LABELS: Record<PriceControlStatus, string> = {
  low: 'Занижена',
  high: 'Завышена',
  no_limit: 'Нет ограничения',
  ok: 'В норме',
  raise: 'Поднять',
};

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
  return STATUS_LABELS[status];
}

function formatPct(value: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value);
}

function statusClass(status: PriceControlStatus): string {
  return status.replaceAll('_', '-');
}

function rowIsMedianWatch(row: PriceControlRow, medianWatch: ReadonlySet<string>): boolean {
  return medianWatch.has(row.offerId);
}

function rowMatchesFilter(
  row: PriceControlRow,
  filter: PriceListFilter | null,
  medianWatch: ReadonlySet<string>,
): boolean {
  if (filter === null) return true;
  if (filter === 'boost_raise') return row.boost?.signal === 'raise';
  if (filter === 'median_watch') return rowIsMedianWatch(row, medianWatch);
  if (filter === 'high') return row.status === 'high' && !rowIsMedianWatch(row, medianWatch);
  return row.status === filter;
}

function chipCount(rows: PriceControlRow[], filter: PriceListFilter, medianWatch: ReadonlySet<string>): number {
  return rows.filter((row) => rowMatchesFilter(row, filter, medianWatch)).length;
}

function rowShowsMedianVisual(
  row: PriceControlRow,
  medianWatch: ReadonlySet<string>,
  pendingMedianEnter: ReadonlySet<string>,
  pendingMedianExit: ReadonlySet<string>,
): boolean {
  if (pendingMedianExit.has(row.offerId)) return false;
  return rowIsMedianWatch(row, medianWatch) || pendingMedianEnter.has(row.offerId);
}

function medianToggleChecked(
  offerId: string,
  medianWatch: ReadonlySet<string>,
  pendingMedianEnter: ReadonlySet<string>,
  pendingMedianExit: ReadonlySet<string>,
): boolean {
  return (medianWatch.has(offerId) && !pendingMedianExit.has(offerId)) || pendingMedianEnter.has(offerId);
}

function rowSurfaceClass(
  row: PriceControlRow,
  medianWatch: ReadonlySet<string>,
  pendingMedianEnter: ReadonlySet<string>,
  pendingMedianExit: ReadonlySet<string>,
): string {
  if (rowShowsMedianVisual(row, medianWatch, pendingMedianEnter, pendingMedianExit)) return 'median-watch';
  return statusClass(row.status);
}

function toBoostRequestRows(rows: PriceControlRow[]): PriceControlBoostRequestRow[] {
  return rows.map((row) => ({
    offerId: row.offerId,
    productId: row.productId,
    price: row.price,
    minPrice: row.minPrice,
    status: row.status,
  }));
}

function clearBoostFields(row: PriceControlRow): PriceControlRow {
  return {
    ...row,
    boost: undefined,
    actions: undefined,
    elasticFit: undefined,
  };
}

function applyBoostPatches(rows: PriceControlRow[], patches: PriceControlBoostPatch[]): PriceControlRow[] {
  const patchMap = new Map(patches.map((patch) => [patch.offerId, patch]));
  return rows.map((row) => {
    const patch = patchMap.get(row.offerId);
    if (!patch) return row;
    return {
      ...row,
      boost: patch.boost ?? undefined,
      actions: patch.actions,
      elasticFit: patch.elasticFit ?? undefined,
      status: patch.status,
    };
  });
}

function priceControlKey(storeId: StoreId, marketplace: MarketplaceId): string {
  return `price-control:${storeId}:${marketplace}`;
}

function readPriceControl(storeId: StoreId, marketplace: MarketplaceId): PriceControlResponse | null {
  try {
    const raw = localStorage.getItem(priceControlKey(storeId, marketplace));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PriceControlResponse;
    if (
      parsed?.storeId !== storeId
      || parsed.marketplace !== marketplace
      || typeof parsed.analyzedAt !== 'string'
      || !Array.isArray(parsed.rows)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writePriceControl(data: PriceControlResponse): void {
  try {
    localStorage.setItem(priceControlKey(data.storeId, data.marketplace), JSON.stringify(data));
  } catch {
    // Квота или закрытое хранилище: снимок остаётся до обновления страницы.
  }
}

function plural(value: number, one: string, few: string, many: string): string {
  const abs = Math.abs(value) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

const MEDIAN_TOGGLE_DELAY_MS = 3000;

function formatAge(analyzedAt: string, now: number): string {
  const then = Date.parse(analyzedAt);
  if (!Number.isFinite(then)) return '';
  const minutes = Math.floor(Math.max(0, now - then) / 60_000);
  if (minutes < 1) return 'только что';
  if (minutes < 60) return `${minutes} ${plural(minutes, 'минуту', 'минуты', 'минут')} назад`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${plural(hours, 'час', 'часа', 'часов')} назад`;
  const days = Math.floor(hours / 24);
  return `${days} ${plural(days, 'день', 'дня', 'дней')} назад`;
}

export function PriceControlPage() {
  const [storeId, setStoreId] = useState<StoreId>('ivf');
  const [marketplace, setMarketplace] = useState<MarketplaceId>('ozon');
  const [minPriceFile, setMinPriceFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [boostLoading, setBoostLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PriceControlResponse | null>(() => readPriceControl('ivf', 'ozon'));
  const [statusFilter, setStatusFilter] = useState<PriceListFilter | null>(null);
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [medianWatch, setMedianWatch] = useState<ReadonlySet<string>>(() => new Set());
  const [medianWatchLoading, setMedianWatchLoading] = useState(false);
  const [medianWatchError, setMedianWatchError] = useState<string | null>(null);
  const [pendingMedianEnter, setPendingMedianEnter] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingMedianExit, setPendingMedianExit] = useState<ReadonlySet<string>>(() => new Set());
  const medianPendingTimers = useRef<Map<string, number>>(new Map());
  const [now, setNow] = useState(() => Date.now());

  const applyMedianWatchIds = (offerIds: string[]) => {
    setMedianWatch(new Set(offerIds));
  };

  const loadMedianWatch = async (targetStore: StoreId, targetMarketplace: MarketplaceId) => {
    if (!supportsMedianWatch(targetMarketplace)) {
      setMedianWatch(new Set());
      setMedianWatchError(null);
      return;
    }
    setMedianWatchLoading(true);
    setMedianWatchError(null);
    try {
      const data = await api.getPriceMedianWatch(targetStore, targetMarketplace);
      applyMedianWatchIds(data.offerIds);
    } catch (reason) {
      setMedianWatch(new Set());
      setMedianWatchError(
        reason instanceof Error ? reason.message : 'Не удалось загрузить метки медианы',
      );
    } finally {
      setMedianWatchLoading(false);
    }
  };

  useEffect(() => {
    for (const timer of medianPendingTimers.current.values()) window.clearTimeout(timer);
    medianPendingTimers.current.clear();
    setPendingMedianEnter(new Set());
    setPendingMedianExit(new Set());
    setResult(readPriceControl(storeId, marketplace));
    setError(null);
    setStatusFilter(null);
    setOnSaleOnly(false);
    void loadMedianWatch(storeId, marketplace);
  }, [storeId, marketplace]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timers = medianPendingTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const clearMedianPendingTimer = (offerId: string) => {
    const timer = medianPendingTimers.current.get(offerId);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      medianPendingTimers.current.delete(offerId);
    }
  };

  const cancelMedianEnter = (offerId: string) => {
    clearMedianPendingTimer(offerId);
    setPendingMedianEnter((prev) => {
      if (!prev.has(offerId)) return prev;
      const next = new Set(prev);
      next.delete(offerId);
      return next;
    });
  };

  const cancelMedianExit = (offerId: string) => {
    clearMedianPendingTimer(offerId);
    setPendingMedianExit((prev) => {
      if (!prev.has(offerId)) return prev;
      const next = new Set(prev);
      next.delete(offerId);
      return next;
    });
  };

  const commitMedianEnter = async (offerId: string) => {
    medianPendingTimers.current.delete(offerId);
    setPendingMedianEnter((prev) => {
      if (!prev.has(offerId)) return prev;
      const next = new Set(prev);
      next.delete(offerId);
      return next;
    });

    const previous = new Set(medianWatch);
    const optimistic = new Set(previous);
    optimistic.add(offerId);
    setMedianWatch(optimistic);
    setMedianWatchError(null);
    try {
      const data = await api.setPriceMedianWatch(storeId, marketplace, offerId, true);
      applyMedianWatchIds(data.offerIds);
    } catch (reason) {
      setMedianWatch(previous);
      setMedianWatchError(
        reason instanceof Error ? reason.message : 'Не удалось сохранить метку медианы',
      );
    }
  };

  const commitMedianExit = async (offerId: string) => {
    medianPendingTimers.current.delete(offerId);
    setPendingMedianExit((prev) => {
      if (!prev.has(offerId)) return prev;
      const next = new Set(prev);
      next.delete(offerId);
      return next;
    });

    const previous = new Set(medianWatch);
    const optimistic = new Set(previous);
    optimistic.delete(offerId);
    setMedianWatch(optimistic);
    setMedianWatchError(null);
    try {
      const data = await api.setPriceMedianWatch(storeId, marketplace, offerId, false);
      applyMedianWatchIds(data.offerIds);
    } catch (reason) {
      setMedianWatch(previous);
      setMedianWatchError(
        reason instanceof Error ? reason.message : 'Не удалось снять метку медианы',
      );
    }
  };

  const selectStore = (next: StoreId) => {
    if (next === storeId || loading) return;
    setStoreId(next);
  };

  const selectMarketplace = (next: MarketplaceId) => {
    if (next === marketplace || loading) return;
    setMarketplace(next);
  };

  const fetchBoost = async (targets: PriceControlRow[]) => {
    if (!result || marketplace !== 'ozon' || targets.length === 0) return;
    setBoostLoading(true);
    setError(null);
    try {
      const offerIds = new Set(targets.map((row) => row.offerId));
      const stripped = result.rows.map((row) => (offerIds.has(row.offerId) ? clearBoostFields(row) : row));
      const boost = await fetchOzonPriceBoost(storeId, toBoostRequestRows(targets));
      const next = {
        ...result,
        rows: applyBoostPatches(stripped, boost.patches),
        boostStatus: boost.boostStatus,
        boostError: boost.boostError,
        boostFetchedAt: boost.boostFetchedAt,
      };
      writePriceControl(next);
      setResult(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось загрузить буст акций');
    } finally {
      setBoostLoading(false);
    }
  };

  const analyze = async () => {
    setLoading(true);
    setError(null);
    setStatusFilter(null);
    setOnSaleOnly(false);
    try {
      const data = await api.analyzePrices(storeId, marketplace, minPriceFile ?? undefined);
      const fresh = {
        ...data,
        boostStatus: undefined,
        boostError: null,
        boostFetchedAt: null,
        rows: data.rows.map(clearBoostFields),
      };
      writePriceControl(fresh);
      setResult(fresh);
      if (data.medianWatchOfferIds) {
        applyMedianWatchIds(data.medianWatchOfferIds);
      } else if (supportsMedianWatch(marketplace)) {
        await loadMedianWatch(storeId, marketplace);
      }
      setNow(Date.now());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось проанализировать цены');
    } finally {
      setLoading(false);
    }
  };

  const isOzon = result?.marketplace === 'ozon';
  const saleKnown = result?.inSaleStatus === 'ok';
  const saleBroken = result?.inSaleStatus === 'unavailable';
  const showMedian = result ? supportsMedianWatch(result.marketplace) : false;
  const onMedianTab = statusFilter === 'median_watch';
  const medianTabRows = result
    ? result.rows.filter((row) => rowIsMedianWatch(row, medianWatch))
    : [];
  const medianTabRowsInSale = saleKnown && onSaleOnly
    ? medianTabRows.filter((row) => row.inSale)
    : medianTabRows;
  const showBoost = isOzon && onMedianTab && result?.boostStatus === 'ok';
  const saleRows = result ? (onSaleOnly && saleKnown ? result.rows.filter((row) => row.inSale) : result.rows) : [];
  const visibleRows = saleRows.filter((row) => rowMatchesFilter(row, statusFilter, medianWatch));
  const statusFilters = showMedian
    ? [
        STATUS_FILTERS[0],
        STATUS_FILTERS[1],
        MEDIAN_FILTER,
        STATUS_FILTERS[2],
      ]
    : STATUS_FILTERS;
  const filters = statusFilters;

  const flipMedianWatch = async (offerId: string) => {
    if (!supportsMedianWatch(marketplace) || medianWatchLoading) return;

    if (pendingMedianEnter.has(offerId)) {
      cancelMedianEnter(offerId);
      return;
    }

    if (pendingMedianExit.has(offerId)) {
      cancelMedianExit(offerId);
      return;
    }

    if (medianWatch.has(offerId)) {
      setPendingMedianExit((prev) => new Set(prev).add(offerId));
      const timer = window.setTimeout(() => {
        void commitMedianExit(offerId);
      }, MEDIAN_TOGGLE_DELAY_MS);
      medianPendingTimers.current.set(offerId, timer);
      return;
    }

    setPendingMedianEnter((prev) => new Set(prev).add(offerId));
    const timer = window.setTimeout(() => {
      void commitMedianEnter(offerId);
    }, MEDIAN_TOGGLE_DELAY_MS);
    medianPendingTimers.current.set(offerId, timer);
  };

  const isMedianToggleOn = (offerId: string) =>
    medianToggleChecked(offerId, medianWatch, pendingMedianEnter, pendingMedianExit);

  const tableColSpan = (withBoost: boolean, withMedian: boolean) => {
    let cols = 3;
    if (withBoost) cols += 2;
    if (withMedian) cols += 1;
    return cols;
  };
  const inSaleListedCount = result ? result.rows.filter((row) => row.inSale).length : 0;
  const inSaleCount = result?.inSaleOfferTotal ?? inSaleListedCount;
  const age = result && result.storeId === storeId && result.marketplace === marketplace
    ? formatAge(result.analyzedAt, now)
    : '';
  const boostAge =
    result?.boostFetchedAt && result.storeId === storeId && result.marketplace === marketplace
      ? formatAge(result.boostFetchedAt, now)
      : '';
  const actionsBusy = loading || boostLoading;
  const emptyText = !result
    ? ''
    : result.rows.length === 0
      ? result.marketplace === 'ozon'
        ? 'Нет товаров'
        : 'Все цены в коридоре'
      : 'В этой группе пусто';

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
        <div className="price-control-run">
          <button
            type="button"
            className="clay-btn"
            disabled={actionsBusy || (marketplace === 'wb' && !minPriceFile)}
            onClick={() => void analyze()}
          >
            {loading ? 'Считаем...' : 'Анализ цен'}
          </button>
          {age && <p className="price-control-age">Цены: <br />{age}</p>}
        </div>
      </section>

      {error && <p className="error-banner">{error}</p>}

      {result && (
        <section className="section">
          <div className="price-control-summary">
            <div className="price-control-summary-toolbar">
              <p className="price-control-total">Проверено {result.totalInSale}</p>
              {(saleKnown || saleBroken) && (
                <label className={`toggle-field price-control-sale-toggle${saleBroken ? ' is-disabled' : ''}`}>
                  <input
                    type="checkbox"
                    className="toggle-input"
                    checked={saleKnown && onSaleOnly}
                    disabled={saleBroken}
                    onChange={(event) => setOnSaleOnly(event.target.checked)}
                  />
                  <span className="toggle-switch" aria-hidden />
                  <span
                    className="toggle-label"
                    title={
                      saleKnown && inSaleCount > inSaleListedCount
                        ? `В продаже по маркетплейсу: ${inSaleCount}. С отклонением цены в этом списке: ${inSaleListedCount}.`
                        : undefined
                    }
                  >
                    {saleKnown ? `В продаже ${inSaleCount}` : 'В продаже'}
                  </span>
                </label>
              )}
              {showBoost && (
                <>
                  <button
                    type="button"
                    className="clay-btn clay-btn-secondary"
                    disabled={actionsBusy || medianTabRowsInSale.length === 0}
                    title="Запросить буст Ozon только для товаров в списке «Ждут медиану»"
                    onClick={() => void fetchBoost(medianTabRowsInSale)}
                  >
                    {boostLoading ? 'Акции...' : 'Буст акций'}
                  </button>
                  {boostAge && <p className="price-control-boost-age">Буст: {boostAge}</p>}
                </>
              )}
            </div>
            <div className="orders-catalog-filters price-control-summary-filters" role="group" aria-label="Фильтр по статусу">
              {filters.map((filter) => {
                const active = statusFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    className={`clay-btn clay-btn-secondary${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setStatusFilter(active ? null : filter.id)}
                  >
                    {filter.label} {chipCount(saleRows, filter.id, medianWatch)}
                  </button>
                );
              })}
            </div>
          </div>

          {medianWatchError && <p className="error-banner">{medianWatchError}</p>}

          {saleBroken && result.inSaleError && <p className="price-boost-warning">{result.inSaleError}</p>}

          {showBoost && result.boostStatus === 'unavailable' && result.boostError && (
            <p className="price-boost-warning">{result.boostError}</p>
          )}

          {visibleRows.length === 0 ? (
            <section className="section clay-card">
              <p className="empty-state">{emptyText}</p>
            </section>
          ) : (
            <div className="clay-card price-control-results">
              <div className="orders-table-wrap">
                <table className="orders-table price-control-table">
                  <colgroup>
                    <col className="price-col-product" />
                    <col className="price-col-corridor" />
                    {showBoost && <col className="price-col-boost" />}
                    {showBoost && <col className="price-col-actions" />}
                    {showMedian && <col className="price-col-median" />}
                    <col className="price-col-status" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Товар</th>
                      <th className="price-th-corridor">
                        Предельная
                        <br />
                        ограничение
                        <br />
                        отклонение
                      </th>
                      {showBoost && <th>Буст</th>}
                      {showBoost && <th>Акции</th>}
                      {showMedian && <th>Ждёт медиану</th>}
                      <th>Статус</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <PriceRow
                        key={row.offerId}
                        row={row}
                        showBoost={showBoost}
                        showMedian={showMedian}
                        colSpan={tableColSpan(showBoost, showMedian)}
                        medianWatch={medianWatch}
                        medianActive={isMedianToggleOn(row.offerId)}
                        medianPendingEnter={pendingMedianEnter.has(row.offerId)}
                        medianPendingExit={pendingMedianExit.has(row.offerId)}
                        medianBusy={medianWatchLoading}
                        onMedianToggle={() => void flipMedianWatch(row.offerId)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="orders-mobile-list price-control-cards">
                {visibleRows.map((row) => (
                  <li
                    key={row.offerId}
                    className={`orders-mobile-card price-row-${rowSurfaceClass(row, medianWatch, pendingMedianEnter, pendingMedianExit)}${pendingMedianEnter.has(row.offerId) || pendingMedianExit.has(row.offerId) ? ' price-row-median-exit' : ''}`}
                  >
                    <div className="price-control-card-head">
                      <ProductCell row={row} />
                      <StatusCell
                        row={row}
                        medianWatch={medianWatch}
                        rowPendingMedianEnter={pendingMedianEnter.has(row.offerId)}
                        rowPendingMedianExit={pendingMedianExit.has(row.offerId)}
                      />
                    </div>
                    <PriceCorridorBlock row={row} />
                    {showMedian && (
                      <MedianWatchToggle
                        active={isMedianToggleOn(row.offerId)}
                        pendingEnter={pendingMedianEnter.has(row.offerId)}
                        pendingExit={pendingMedianExit.has(row.offerId)}
                        disabled={medianWatchLoading}
                        onToggle={() => void flipMedianWatch(row.offerId)}
                      />
                    )}
                    {showBoost && (
                      <dl className="price-control-card-grid price-control-boost-grid">
                        <div>
                          <dt>Буст</dt>
                          <dd>{formatBoostPercentCell(row)}</dd>
                        </div>
                        <div>
                          <dt>Акции</dt>
                          <dd>{actionsCount(row)}</dd>
                        </div>
                      </dl>
                    )}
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
        <span className="order-article-code" title={row.offerId}>{row.offerId}</span>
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

function MedianWatchToggle({
  active,
  pendingEnter,
  pendingExit,
  disabled,
  onToggle,
}: {
  active: boolean;
  pendingEnter?: boolean;
  pendingExit?: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <label
      className={`toggle-field price-median-toggle${disabled ? ' is-disabled' : ''}${pendingEnter ? ' is-pending-enter' : ''}${pendingExit ? ' is-pending-exit' : ''}`}
      title={
        pendingEnter
          ? 'Повторное нажатие отменит отправку в «Ждут медиану»'
          : pendingExit
            ? 'Повторное нажатие отменит снятие метки'
            : 'Завышенная цена намеренная: поднимаем медиану Ozon, в «Завышена» не попадает'
      }
    >
      <input
        type="checkbox"
        className="toggle-input"
        checked={active}
        disabled={disabled}
        onChange={onToggle}
      />
      <span className="toggle-switch" aria-hidden />
      <span className="toggle-label">Ждёт медиану</span>
    </label>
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

function StatusCell({
  row,
  medianWatch,
  rowPendingMedianEnter = false,
  rowPendingMedianExit = false,
}: {
  row: PriceControlRow;
  medianWatch: ReadonlySet<string>;
  rowPendingMedianEnter?: boolean;
  rowPendingMedianExit?: boolean;
}) {
  if (!rowPendingMedianExit && (rowIsMedianWatch(row, medianWatch) || rowPendingMedianEnter)) {
    return (
      <div className="price-status-stack">
        <span className="price-status price-status-median">Ждёт медиану</span>
        {row.status === 'high' && <span className="price-status-note">Завышена — ок</span>}
        {row.status !== 'high' && row.status !== 'ok' && (
          <span className="price-status-note">{statusLabel(row.status)}</span>
        )}
      </div>
    );
  }
  if (row.boost?.signal === 'raise' && row.status !== 'raise') {
    return (
      <div className="price-status-stack">
        <span className="price-status price-status-raise">Поднять</span>
        <span className="price-status-note">{statusLabel(row.status)}</span>
      </div>
    );
  }
  return (
    <span className={`price-status price-status-${statusClass(row.status)}`}>{statusLabel(row.status)}</span>
  );
}

function formatBoostPercentCell(row: PriceControlRow): string {
  const boost = row.boost?.currentBoost;
  if (boost == null) return '0';
  return `${formatPct(boost)}%`;
}

function actionsCount(row: PriceControlRow): number {
  return row.actions?.length ?? 0;
}

function PriceCorridorCell({ row }: { row: PriceControlRow }) {
  return (
    <td className="price-num price-corridor-cell">
      <span className="price-corridor-stack">
        <span>{formatMoney(row.price)}</span>
        <span>{formatMoney(row.minPrice)}</span>
        <span>{formatDeviation(row)}</span>
      </span>
    </td>
  );
}

function PriceCorridorBlock({ row }: { row: PriceControlRow }) {
  return (
    <dl className="price-control-card-grid price-corridor-card">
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
  );
}

function ActionsCell({ row }: { row: PriceControlRow }) {
  const count = actionsCount(row);
  const actions = row.actions ?? [];
  return (
    <span
      className={`price-actions${count === 0 ? ' is-empty' : ''}`}
      title={actions.map((action) => action.actionTitle).join('\n')}
    >
      {count}
    </span>
  );
}

function PriceRow({
  row,
  showBoost,
  showMedian,
  colSpan,
  medianWatch,
  medianActive,
  medianPendingEnter,
  medianPendingExit,
  medianBusy,
  onMedianToggle,
}: {
  row: PriceControlRow;
  showBoost: boolean;
  showMedian: boolean;
  colSpan: number;
  medianWatch: ReadonlySet<string>;
  medianActive: boolean;
  medianPendingEnter: boolean;
  medianPendingExit: boolean;
  medianBusy: boolean;
  onMedianToggle: () => void;
}) {
  const visualMedian =
    !medianPendingExit && (rowIsMedianWatch(row, medianWatch) || medianPendingEnter);
  const rowClass = visualMedian ? 'median-watch' : statusClass(row.status);
  const showPendingMeter = medianPendingEnter || medianPendingExit;
  return (
    <>
      <tr className={`price-row-${rowClass}${showPendingMeter ? ' price-row-median-exit' : ''}`}>
        <td>
          <ProductCell row={row} />
        </td>
        <PriceCorridorCell row={row} />
        {showBoost && <td className="price-num">{formatBoostPercentCell(row)}</td>}
        {showBoost && (
          <td>
            <ActionsCell row={row} />
          </td>
        )}
        {showMedian && (
          <td>
            <MedianWatchToggle
              active={medianActive}
              pendingEnter={medianPendingEnter}
              pendingExit={medianPendingExit}
              disabled={medianBusy}
              onToggle={onMedianToggle}
            />
          </td>
        )}
        <td>
          <StatusCell
            row={row}
            medianWatch={medianWatch}
            rowPendingMedianEnter={medianPendingEnter}
            rowPendingMedianExit={medianPendingExit}
          />
        </td>
      </tr>
      {showPendingMeter && (
        <tr className="price-median-exit-meter-row" aria-hidden>
          <td colSpan={colSpan} className="price-median-exit-meter-cell">
            <div
              className="price-median-exit-bar"
              style={{ animationDuration: `${MEDIAN_TOGGLE_DELAY_MS}ms` }}
            />
          </td>
        </tr>
      )}
    </>
  );
}
