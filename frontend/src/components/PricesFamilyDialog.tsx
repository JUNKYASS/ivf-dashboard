import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  PricesFamilyInputs,
  PricesFamilyPatch,
  PricesFamilyView,
  PricesInputLocks,
  PricesTaxProfile,
  PricesValueSpread,
} from '../types';
import { calculateUnitEconomics } from '../utils/unitEconomics';
import { PricesAnalyzeControl, last30DaysRange } from './PricesAnalyzeControl';
import { formatRuDate } from '../utils/ruDate';

type Props = {
  family: PricesFamilyView;
  tax: PricesTaxProfile;
  busy: boolean;
  analyzing: boolean;
  defaultFrom: string;
  defaultTo: string;
  onClose: () => void;
  onPatchFamily: (patch: PricesFamilyPatch) => Promise<void>;
  onPatchTax: (patch: Partial<PricesTaxProfile>) => Promise<void>;
  onAnalyze: (from: string, to: string) => Promise<void>;
  onRefreshInput: (from: string, to: string, field: keyof PricesFamilyInputs) => Promise<void>;
};

const REFRESHABLE_INPUT_KEYS = new Set<keyof PricesFamilyInputs>([
  'price',
  'commissionRate',
  'acquiringRate',
  'dropoff',
  'logistics',
  'lastMile',
  'reverse',
  'penalty',
]);

function RefreshIcon() {
  return (
    <svg className="prices-input-refresh-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden>
      <path
        fill="currentColor"
        d="M13.65 2.35A7.96 7.96 0 0 0 8 0a8 8 0 1 0 7.75 10h-2.1A6 6 0 1 1 8 2c1.65 0 3.15.67 4.24 1.76L9 7h7V0l-2.35 2.35z"
      />
    </svg>
  );
}

const FAMILY_FIELDS: Array<{ key: keyof PricesFamilyInputs; label: string; unit: string; percent?: boolean }> = [
  { key: 'price', label: 'Цена продажи', unit: '₽' },
  { key: 'cost', label: 'Себестоимость', unit: '₽' },
  { key: 'commissionRate', label: 'Комиссия МП', unit: '%', percent: true },
  { key: 'acquiringRate', label: 'Эквайринг', unit: '%', percent: true },
  { key: 'dropoff', label: 'Обработка отправления', unit: '₽' },
  { key: 'logistics', label: 'Логистика', unit: '₽' },
  { key: 'lastMile', label: 'Последняя миля', unit: '₽' },
  { key: 'reverse', label: 'Обратная логистика', unit: '₽' },
  { key: 'penalty', label: 'Штраф Ozon', unit: '₽' },
];

const LOCKED_TAX_FIELDS: Array<{ key: keyof PricesTaxProfile; label: string }> = [
  { key: 'usnRate', label: 'Налог УСН' },
  { key: 'vatRate', label: 'НДС' },
  { key: 'minTaxRate', label: 'Мин. налог УСН' },
];

const SAVE_DELAY_MS = 1500;
const money = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function formatMoney(value: number | null): string {
  return value == null ? '—' : money.format(value);
}

function formatPct(value: number | null): string {
  return value == null ? '—' : `${pct.format(value * 100)}%`;
}

function formatInputNumber(value: number | null, percent?: boolean): string {
  if (value == null) return '';
  const shown = percent ? value * 100 : value;
  const rounded = Math.round(shown * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function parseInput(raw: string, percent?: boolean): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return percent ? parsed / 100 : parsed;
}

function formatSpreadValue(value: number, percent?: boolean): string {
  const shown = percent ? value * 100 : value;
  const rounded = Math.round(shown * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return percent ? `${text}%` : `${text} ₽`;
}

function formatSaleAverage(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}

function periodFeeTotalRub(
  key: 'reverse' | 'penalty',
  analysis: PricesFamilyView['analysis'],
  perSale: number | null,
): number | null {
  if (!analysis) return null;
  const stored = key === 'reverse' ? analysis.reverseTotal : analysis.penaltyTotal;
  if (stored != null) return stored;
  if (perSale != null && analysis.sales > 0) {
    return Math.round(perSale * analysis.sales * 100) / 100;
  }
  return null;
}

function NumberField({
  label,
  unit,
  value,
  percent,
  disabled,
  locked,
  valueLocked,
  onToggleValueLock,
  fieldRefreshing,
  onRefreshField,
  spread,
  spreadScope,
  periodSales,
  periodTotalRub,
  onChange,
  onFocus,
  onBlur,
}: {
  label: string;
  unit: string;
  value: number | null;
  percent?: boolean;
  disabled?: boolean;
  locked?: boolean;
  valueLocked?: boolean;
  onToggleValueLock?: () => void;
  fieldRefreshing?: boolean;
  onRefreshField?: () => void;
  spread?: PricesValueSpread | null;
  spreadScope?: 'sale' | 'posting' | 'unit' | 'return' | 'penalty';
  periodSales?: number | null;
  periodTotalRub?: number | null;
  onChange?: (raw: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const readOnly = Boolean(locked || valueLocked);

  return (
    <label className={`prices-field${spread ? ' prices-field-tip' : ''}`}>
      <span>{label}, {unit}</span>
      <span className="prices-input-wrap">
        <input
          className={`clay-input${readOnly ? ' prices-input-locked' : ''}`}
          inputMode="decimal"
          value={draft ?? formatInputNumber(value, percent)}
          disabled={disabled && !valueLocked}
          readOnly={readOnly}
          onFocus={() => {
            if (!readOnly) {
              setDraft(formatInputNumber(value, percent));
              onFocus?.();
            }
          }}
          onChange={(event) => {
            setDraft(event.target.value);
            onChange?.(event.target.value);
          }}
          onBlur={() => {
            setDraft(null);
            onBlur?.();
          }}
        />
        {(onRefreshField || onToggleValueLock) && (
          <span className="prices-input-actions">
            {onRefreshField && (
              <button
                type="button"
                className={`prices-input-refresh${fieldRefreshing ? ' is-loading' : ''}`}
                disabled={disabled || fieldRefreshing}
                aria-label="Обновить значение из Ozon за выбранный период"
                title="Подтянуть из анализа Ozon за период в шапке"
                onClick={(event) => {
                  event.preventDefault();
                  onRefreshField();
                }}
              >
                <RefreshIcon />
              </button>
            )}
            {onToggleValueLock && (
              <button
                type="button"
                className={`prices-input-lock${valueLocked ? ' is-locked' : ''}`}
                aria-pressed={valueLocked}
                aria-label={valueLocked ? 'Разблокировать значение' : 'Заблокировать значение от перезаписи анализом'}
                title={valueLocked ? 'Разблокировать' : 'Не перезаписывать при анализе'}
                onClick={(event) => {
                  event.preventDefault();
                  onToggleValueLock();
                }}
              >
                {valueLocked ? '🔒' : '🔓'}
              </button>
            )}
          </span>
        )}
      </span>
      {spread && (
        <span className="prices-spread-tip">
          {spreadScope === 'return' && (
            <>
              На возврат
              <br />
            </>
          )}
          {spreadScope === 'penalty' && (
            <>
              На штраф
              <br />
            </>
          )}
          {spreadScope === 'posting' && (
            <>
              На отправление
              <br />
            </>
          )}
          {spreadScope === 'unit' && (
            <>
              На штуку
              <br />
            </>
          )}
          Мин {formatSpreadValue(spread.min, percent)} – макс {formatSpreadValue(spread.max, percent)}
          <br />
          Средняя {formatSpreadValue(spread.avg, percent)}
          <br />
          Медиана {formatSpreadValue(spread.median, percent)}
          {(spreadScope === 'return' || spreadScope === 'penalty') && periodTotalRub != null && (
            <>
              <br />
              <br />
              Сумма итого {formatMoney(periodTotalRub)} ₽
            </>
          )}
          {(spreadScope === 'return' || spreadScope === 'penalty') && periodSales != null && (
            <>
              <br />
              Продаж всего {periodSales}
            </>
          )}
          {(spreadScope === 'return' || spreadScope === 'penalty') && value != null && (
            <>
              <br />
              Средняя на продажу {formatSaleAverage(value)} ₽
            </>
          )}
        </span>
      )}
    </label>
  );
}

export function PricesFamilyDialog({
  family,
  tax,
  busy,
  analyzing,
  defaultFrom,
  defaultTo,
  onClose,
  onPatchFamily,
  onPatchTax,
  onAnalyze,
  onRefreshInput,
}: Props) {
  const [inputs, setInputs] = useState(family.inputs);
  const [inputLocks, setInputLocks] = useState<PricesInputLocks>(family.inputLocks ?? {});
  const [targetMargin, setTargetMargin] = useState(tax.targetMargin);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const familyTimer = useRef<number | null>(null);
  const taxTimer = useRef<number | null>(null);
  const pendingFamily = useRef<Partial<PricesFamilyInputs>>({});
  const pendingTax = useRef<Partial<PricesTaxProfile>>({});
  const focusedFields = useRef(0);
  const seenAnalysisAt = useRef(family.analysis?.analyzedAt ?? null);
  const [noSalesAfterAnalyze, setNoSalesAfterAnalyze] = useState(false);
  const [refreshingField, setRefreshingField] = useState<keyof PricesFamilyInputs | null>(null);
  const [refreshFieldError, setRefreshFieldError] = useState<string | null>(null);

  useEffect(() => {
    focusedFields.current = 0;
    setInputs(family.inputs);
    setInputLocks(family.inputLocks ?? {});
  }, [family.familyKey]);

  useEffect(() => {
    if (focusedFields.current > 0 || familyTimer.current != null) return;
    setInputs(family.inputs);
    setInputLocks(family.inputLocks ?? {});
  }, [family.updatedAt]);

  useEffect(() => {
    const analyzedAt = family.analysis?.analyzedAt ?? null;
    if (analyzedAt && analyzedAt !== seenAnalysisAt.current) {
      seenAnalysisAt.current = analyzedAt;
      setNoSalesAfterAnalyze(family.analysis?.sales === 0);
    }
  }, [family.analysis]);

  useEffect(() => {
    if (focusedFields.current > 0 || taxTimer.current != null) return;
    setTargetMargin(tax.targetMargin);
  }, [tax.targetMargin]);

  const result = useMemo(
    () => calculateUnitEconomics(inputs, { ...tax, targetMargin }),
    [inputs, tax, targetMargin],
  );

  const flushFamily = () => {
    if (familyTimer.current != null) {
      window.clearTimeout(familyTimer.current);
      familyTimer.current = null;
    }
    const patch = pendingFamily.current;
    pendingFamily.current = {};
    if (Object.keys(patch).length === 0) return;
    void onPatchFamily(patch);
  };

  const flushTax = () => {
    if (taxTimer.current != null) {
      window.clearTimeout(taxTimer.current);
      taxTimer.current = null;
    }
    const patch = pendingTax.current;
    pendingTax.current = {};
    if (Object.keys(patch).length === 0) return;
    void onPatchTax(patch);
  };

  const markFocused = () => {
    focusedFields.current += 1;
  };

  const markBlurred = (flush: () => void) => {
    focusedFields.current = Math.max(0, focusedFields.current - 1);
    flush();
  };

  const close = () => {
    flushFamily();
    flushTax();
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (familyTimer.current != null) window.clearTimeout(familyTimer.current);
      if (taxTimer.current != null) window.clearTimeout(taxTimer.current);
    };
  }, [onClose]);

  const changeFamily = (key: keyof PricesFamilyInputs, raw: string, percent?: boolean) => {
    const value = parseInput(raw, percent);
    setInputs((current) => ({ ...current, [key]: value }));
    pendingFamily.current = { ...pendingFamily.current, [key]: value };
    if (familyTimer.current != null) window.clearTimeout(familyTimer.current);
    familyTimer.current = window.setTimeout(flushFamily, SAVE_DELAY_MS);
  };

  const toggleInputLock = (key: keyof PricesFamilyInputs) => {
    const next = !inputLocks[key];
    setInputLocks((current) => {
      const updated = { ...current };
      if (next) updated[key] = true;
      else delete updated[key];
      return updated;
    });
    void onPatchFamily({ inputLocks: { [key]: next } });
  };

  const fieldLockProps = (key: keyof PricesFamilyInputs) => {
    if (!REFRESHABLE_INPUT_KEYS.has(key)) return {};
    return {
      valueLocked: Boolean(inputLocks[key]),
      onToggleValueLock: () => toggleInputLock(key),
      fieldRefreshing: refreshingField === key,
      onRefreshField: () => void refreshInputField(key),
    };
  };

  const refreshInputField = async (key: keyof PricesFamilyInputs) => {
    if (refreshingField != null || analyzing) return;
    setRefreshFieldError(null);
    flushFamily();
    setRefreshingField(key);
    try {
      await onRefreshInput(from, to, key);
    } catch (reason) {
      setRefreshFieldError(reason instanceof Error ? reason.message : 'Не удалось обновить поле');
    } finally {
      setRefreshingField(null);
    }
  };

  const changeTargetMargin = (raw: string) => {
    const value = parseInput(raw, true);
    if (value == null) return;
    setTargetMargin(value);
    pendingTax.current = { targetMargin: value };
    if (taxTimer.current != null) window.clearTimeout(taxTimer.current);
    taxTimer.current = window.setTimeout(flushTax, SAVE_DELAY_MS);
  };

  const runAnalyze = async () => {
    flushFamily();
    flushTax();
    await onAnalyze(from, to);
  };

  return (
    <div className="stock-excel-overlay" onClick={close}>
      <div
        className="clay-card prices-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prices-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="stock-excel-dialog-head">
          <h2 id="prices-dialog-title">{family.displayName}</h2>
          <button type="button" className="stock-excel-close" aria-label="Закрыть" onClick={close}>
            ×
          </button>
        </div>
        <div className="prices-dialog-analyze">
          <PricesAnalyzeControl
            from={from}
            to={to}
            analyzing={analyzing}
            disabled={busy}
            onFrom={setFrom}
            onTo={setTo}
            onLast30Days={() => {
              const range = last30DaysRange();
              setFrom(range.from);
              setTo(range.to);
            }}
            onAnalyze={() => void runAnalyze()}
          />
          {family.analysis && (
            <p className="section-hint">
              Анализ {formatRuDate(family.analysis.from)}–{formatRuDate(family.analysis.to)}, продаж {family.analysis.sales}
            </p>
          )}
        </div>
        {noSalesAfterAnalyze && family.analysis && (
          <p className="section-hint">Нет продаж за период {formatRuDate(family.analysis.from)}–{formatRuDate(family.analysis.to)}</p>
        )}
        {refreshFieldError && <p className="section-hint prices-field-refresh-error">{refreshFieldError}</p>}
        <div className="prices-dialog-grid">
          <div className="prices-dialog-fields">
            <section>
              <h3>Товар и ставки</h3>
              {FAMILY_FIELDS.slice(0, 2).map((field) => (
                <NumberField
                  key={field.key}
                  label={field.label}
                  unit={field.unit}
                  value={inputs[field.key]}
                  percent={field.percent}
                  disabled={analyzing}
                  {...fieldLockProps(field.key)}
                  onChange={(raw) => changeFamily(field.key, raw, field.percent)}
                  onFocus={markFocused}
                  onBlur={() => markBlurred(flushFamily)}
                />
              ))}
              <NumberField
                label="Стоимость работы"
                unit="₽"
                value={inputs.laborCost}
                disabled={analyzing}
                {...fieldLockProps('laborCost')}
                onChange={(raw) => changeFamily('laborCost', raw)}
                onFocus={markFocused}
                onBlur={() => markBlurred(flushFamily)}
              />
              {LOCKED_TAX_FIELDS.map((field) => (
                <NumberField
                  key={field.key}
                  label={field.label}
                  unit="%"
                  value={tax[field.key]}
                  percent
                  locked
                />
              ))}
              <NumberField
                label="Целевая маржа"
                unit="%"
                value={targetMargin}
                percent
                disabled={analyzing}
                onChange={changeTargetMargin}
                onFocus={markFocused}
                onBlur={() => markBlurred(flushTax)}
              />
            </section>
            <section className="prices-dialog-fees">
              <h3>Удержания Ozon</h3>
              {FAMILY_FIELDS.slice(2).map((field) => (
                <NumberField
                  key={field.key}
                  label={field.label}
                  unit={field.unit}
                  value={inputs[field.key]}
                  percent={field.percent}
                  disabled={analyzing}
                  {...fieldLockProps(field.key)}
                  spread={family.analysis?.spreads?.[field.key as keyof NonNullable<typeof family.analysis.spreads>] ?? null}
                  spreadScope={
                    field.key === 'reverse'
                      ? 'return'
                      : field.key === 'penalty'
                        ? 'penalty'
                        : field.key === 'logistics' || field.key === 'lastMile'
                          ? 'unit'
                          : 'sale'
                  }
                  periodSales={
                    field.key === 'reverse' || field.key === 'penalty' ? (family.analysis?.sales ?? null) : null
                  }
                  periodTotalRub={
                    field.key === 'reverse' || field.key === 'penalty'
                      ? periodFeeTotalRub(field.key, family.analysis, inputs[field.key])
                      : null
                  }
                  onChange={(raw) => changeFamily(field.key, raw, field.percent)}
                  onFocus={markFocused}
                  onBlur={() => markBlurred(flushFamily)}
                />
              ))}
            </section>
          </div>
          <section className="prices-dialog-calc">
            <h3>Расчёт</h3>
            <dl className="prices-calc">
              <div><dt>Комиссия, ₽</dt><dd>{formatMoney(result.commissionRub)}</dd></div>
              <div><dt>Эквайринг, ₽</dt><dd>{formatMoney(result.acquiringRub)}</dd></div>
              <div><dt>Итого удержания Ozon</dt><dd>{formatMoney(result.ozonTotal)}</dd></div>
              <div><dt>К выплате после Ozon</dt><dd>{formatMoney(result.payout)}</dd></div>
              <div><dt>НДС исходящий</dt><dd>{formatMoney(result.vatOut)}</dd></div>
              <div><dt>НДС входящий с себестоимости</dt><dd>{formatMoney(result.vatInCost)}</dd></div>
              <div><dt>НДС входящий с услуг Ozon</dt><dd>{formatMoney(result.vatInOzon)}</dd></div>
              <div><dt>НДС к уплате</dt><dd>{formatMoney(result.vatPayable)}</dd></div>
              <div><dt>Доход УСН без НДС</dt><dd>{formatMoney(result.incomeExVat)}</dd></div>
              <div><dt>Прибыль до УСН</dt><dd>{formatMoney(result.profitBeforeUsn)}</dd></div>
              <div><dt>УСН с прибыли</dt><dd>{formatMoney(result.usnOnProfit)}</dd></div>
              <div><dt>Минимальный налог</dt><dd>{formatMoney(result.minTax)}</dd></div>
              <div><dt>УСН к уплате</dt><dd>{formatMoney(result.usnPaid)}</dd></div>
              <div><dt>Фактическая маржа</dt><dd>{formatPct(result.margin)}</dd></div>
              <div><dt>Цена для маржи 7%</dt><dd>{formatMoney(result.priceForTarget)}</dd></div>
              <div><dt>Маржа базы до УСН</dt><dd>{formatPct(result.baseMargin)}</dd></div>
              <div className={`prices-calc-net${result.net != null && result.net < 0 ? ' is-neg' : ''}`}>
                <dt>Чистая прибыль</dt>
                <dd>{formatMoney(result.net)}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
