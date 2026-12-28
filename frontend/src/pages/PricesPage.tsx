import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { PricesAnalyzeControl, last30DaysRange } from '../components/PricesAnalyzeControl';
import { PricesFamilyDialog } from '../components/PricesFamilyDialog';
import { STORES } from '../stores/registry';
import type {
  PricesFamilyInputs,
  PricesFamilyPatch,
  PricesFamilyView,
  PricesMarketplace,
  PricesSnapshot,
  PricesTaxProfile,
  StoreId,
} from '../types';
import { calculateUnitEconomics } from '../utils/unitEconomics';
import { parseFamilyKey } from '../utils/pricesFamily';
import { formatRuDate } from '../utils/ruDate';

const MARKETPLACES: { id: PricesMarketplace; label: string }[] = [
  { id: 'ozon', label: 'Ozon' },
  { id: 'wb', label: 'Wildberries' },
  { id: 'ym', label: 'Яндекс Маркет' },
];

const CABINET_TAX: Record<string, Pick<PricesTaxProfile, 'usnRate' | 'vatRate' | 'minTaxRate'>> = {
  'tk:ozon': { usnRate: 0.15, vatRate: 0.22, minTaxRate: 0.01 },
  'ivf:ozon': { usnRate: 0.05, vatRate: 0.22, minTaxRate: 0.01 },
};

const money = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function formatMoney(value: number | null): string {
  return value == null ? '—' : money.format(value);
}

function formatPct(value: number | null): string {
  return value == null ? '—' : `${pct.format(value * 100)}%`;
}

function formatRate(value: number): string {
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value * 100)}%`;
}

function taxCaption(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  tax: PricesTaxProfile | null,
): string {
  const source = tax ?? CABINET_TAX[`${storeId}:${marketplace}`] ?? null;
  if (!source) return 'Налоговый режим не задан';
  return `УСН ${formatRate(source.usnRate)} + НДС ${formatRate(source.vatRate)}, минималка ${formatRate(source.minTaxRate)}`;
}

function missingCalcData(family: PricesFamilyView): boolean {
  return family.inputs.price == null || family.inputs.cost == null;
}

function withLiveResult(family: PricesFamilyView, tax: PricesTaxProfile): PricesFamilyView {
  return { ...family, result: calculateUnitEconomics(family.inputs, tax) };
}

export function PricesPage() {
  const defaults = last30DaysRange();
  const [storeId, setStoreId] = useState<StoreId>('tk');
  const [marketplace, setMarketplace] = useState<PricesMarketplace>('ozon');
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [snapshot, setSnapshot] = useState<PricesSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [newFamily, setNewFamily] = useState('');

  const sliceReady = storeId === 'tk' && marketplace === 'ozon';

  const load = async (nextStore = storeId, nextMarketplace = marketplace) => {
    if (nextStore !== 'tk' || nextMarketplace !== 'ozon') {
      setSnapshot(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setSnapshot(await api.getPrices(nextStore, nextMarketplace));
    } catch (reason) {
      setSnapshot(null);
      setError(reason instanceof Error ? reason.message : 'Не удалось загрузить цены');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(storeId, marketplace);
  }, [storeId, marketplace]);

  const liveSnapshot = snapshot && snapshot.storeId === storeId && snapshot.marketplace === marketplace
    ? snapshot
    : null;

  const families = useMemo(() => {
    if (!liveSnapshot) return [];
    return liveSnapshot.families.map((family) => withLiveResult(family, liveSnapshot.tax));
  }, [liveSnapshot]);

  const openFamily = families.find((family) => family.familyKey === openKey) ?? null;

  const applySnapshot = (next: PricesSnapshot) => {
    setSnapshot(next);
  };

  const runAnalyze = async (nextFrom = from, nextTo = to, familyKey?: string) => {
    if (!sliceReady || analyzing) return;
    setAnalyzing(true);
    setError(null);
    try {
      applySnapshot(await api.analyzePricesPeriod(storeId, marketplace, nextFrom, nextTo, familyKey));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Анализ не удался');
    } finally {
      setAnalyzing(false);
    }
  };

  const refreshFamilyInput = async (
    familyKey: string,
    nextFrom: string,
    nextTo: string,
    field: keyof PricesFamilyInputs,
  ) => {
    if (!sliceReady || analyzing) return;
    setAnalyzing(true);
    setError(null);
    try {
      applySnapshot(await api.refreshPricesFamilyInput(storeId, marketplace, familyKey, nextFrom, nextTo, field));
    } finally {
      setAnalyzing(false);
    }
  };

  const patchFamily = async (familyKey: string, patch: PricesFamilyPatch) => {
    setSaving(true);
    setError(null);
    try {
      applySnapshot(await api.patchPricesFamily(storeId, marketplace, familyKey, patch));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось сохранить');
    } finally {
      setSaving(false);
    }
  };

  const patchTax = async (patch: Partial<PricesTaxProfile>) => {
    setSaving(true);
    setError(null);
    try {
      applySnapshot(await api.patchPricesTax(storeId, marketplace, patch));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось сохранить ставки');
    } finally {
      setSaving(false);
    }
  };

  const addFamily = async () => {
    const key = parseFamilyKey(newFamily);
    if (!key) {
      setError('Укажите группу артикулов GT, TT или LT');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      applySnapshot(await api.addPricesFamily(storeId, marketplace, key));
      setNewFamily('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось добавить группу артикулов');
    } finally {
      setSaving(false);
    }
  };

  const statusText = analyzing
    ? 'Считаем…'
    : liveSnapshot?.lastAnalysis
      ? `Анализ ${formatRuDate(liveSnapshot.lastAnalysis.from)}–${formatRuDate(liveSnapshot.lastAnalysis.to)}, продаж ${liveSnapshot.lastAnalysis.sales}`
      : loading
        ? 'Загрузка…'
        : 'Задайте период и нажмите «Анализировать»';

  return (
    <div className="prices-page">
      <h1 className="page-title">Unit-экономика</h1>

      <section className="section clay-card orders-actions">
        <div className="orders-filter-rows">
          <div className="orders-catalog-filters" role="group" aria-label="Кабинет">
            {STORES.map((store) => (
              <button
                key={store.id}
                type="button"
                className={`clay-btn clay-btn-secondary${storeId === store.id ? ' is-active' : ''}`}
                aria-pressed={storeId === store.id}
                disabled={analyzing}
                onClick={() => setStoreId(store.id)}
              >
                {store.shortLabel}
              </button>
            ))}
          </div>
          <div className="orders-catalog-filters prices-marketplaces" role="group" aria-label="Маркетплейс">
            {MARKETPLACES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`clay-btn clay-btn-secondary${item.id === marketplace ? ' is-active' : ''}`}
                aria-pressed={item.id === marketplace}
                disabled={analyzing}
                onClick={() => setMarketplace(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <p className="prices-tax-caption">{taxCaption(storeId, marketplace, liveSnapshot?.tax ?? null)}</p>

        <PricesAnalyzeControl
          from={from}
          to={to}
          analyzing={analyzing}
          disabled={!sliceReady}
          onFrom={setFrom}
          onTo={setTo}
          onLast30Days={() => {
            const range = last30DaysRange();
            setFrom(range.from);
            setTo(range.to);
          }}
          onAnalyze={() => void runAnalyze()}
        />
        <p className="section-hint">{statusText}</p>
        {error && <p className="prices-error">{error}</p>}
      </section>

      <section className="section clay-card">
        <div className="prices-add">
          <input
            className="clay-input"
            placeholder="Добавить группу артикулов, например 2GT-220120-BZ-33"
            value={newFamily}
            onChange={(event) => setNewFamily(event.target.value)}
          />
          <button type="button" className="clay-btn clay-btn-secondary" disabled={!sliceReady || saving} onClick={() => void addFamily()}>
            Добавить
          </button>
        </div>

        <div className="orders-table-wrap">
          <table className="orders-table prices-table">
            <thead>
              <tr>
                <th>Группа артикулов</th>
                <th>Цена</th>
                <th>Себестоимость</th>
                <th>Чистая</th>
                <th>Маржа</th>
              </tr>
            </thead>
            <tbody>
              {families.map((family) => {
                const incomplete = missingCalcData(family);
                return (
                  <tr
                    key={family.familyKey}
                    className={`prices-row${incomplete ? ' is-incomplete' : ''}`}
                    title={incomplete ? 'Не хватает цены или себестоимости' : undefined}
                    onClick={() => setOpenKey(family.familyKey)}
                  >
                    <td>{family.displayName}</td>
                    <td>{formatMoney(family.inputs.price)}</td>
                    <td>{formatMoney(family.inputs.cost)}</td>
                    <td className={family.result.net != null && family.result.net < 0 ? 'prices-net-neg' : undefined}>
                      {formatMoney(family.result.net)}
                    </td>
                    <td className={family.result.margin != null && family.result.margin < (liveSnapshot?.tax.targetMargin ?? 0.07) ? 'prices-margin-low' : undefined}>
                      {formatPct(family.result.margin)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <ul className="orders-mobile-list prices-cards">
          {families.map((family) => {
            const incomplete = missingCalcData(family);
            return (
              <li key={family.familyKey}>
                <button
                  type="button"
                  className={`orders-mobile-card prices-card${incomplete ? ' is-incomplete' : ''}`}
                  onClick={() => setOpenKey(family.familyKey)}
                >
                  <strong>{family.displayName}</strong>
                  <span className={family.result.net != null && family.result.net < 0 ? 'prices-net-neg' : undefined}>
                    {formatMoney(family.result.net)}
                  </span>
                  <span className={family.result.margin != null && family.result.margin < (liveSnapshot?.tax.targetMargin ?? 0.07) ? 'prices-margin-low' : undefined}>
                    {formatPct(family.result.margin)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {!sliceReady && <p className="empty-state">В этой версии считается только ТК и Ozon</p>}
        {sliceReady && !loading && families.length === 0 && <p className="empty-state">Нет групп артикулов</p>}
      </section>

      {openFamily && liveSnapshot && (
        <PricesFamilyDialog
          family={openFamily}
          tax={liveSnapshot.tax}
          busy={saving || analyzing}
          analyzing={analyzing}
          defaultFrom={from}
          defaultTo={to}
          onClose={() => setOpenKey(null)}
          onPatchFamily={(patch) => patchFamily(openFamily.familyKey, patch)}
          onPatchTax={patchTax}
          onAnalyze={(nextFrom, nextTo) => runAnalyze(nextFrom, nextTo, openFamily.familyKey)}
          onRefreshInput={(nextFrom, nextTo, field) => refreshFamilyInput(openFamily.familyKey, nextFrom, nextTo, field)}
        />
      )}
    </div>
  );
}
