import { useEffect, useRef, useState } from 'react';
import { formatRuDate, maskRuDate, parseRuDate } from '../utils/ruDate';

type Props = {
  from: string;
  to: string;
  analyzing: boolean;
  disabled: boolean;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  onLast30Days: () => void;
  onAnalyze: () => void;
};

export function last30DaysRange(now = new Date()): { from: string; to: string } {
  const pad = (value: number) => String(value).padStart(2, '0');
  const isoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = new Date(to);
  from.setDate(from.getDate() - 29);
  return { from: isoDate(from), to: isoDate(to) };
}

function isLast30Days(from: string, to: string, now = new Date()): boolean {
  const range = last30DaysRange(now);
  return from === range.from && to === range.to;
}

function RuDateInput({
  value,
  disabled,
  onChange,
  onPickerToggle,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onPickerToggle?: (open: boolean) => void;
}) {
  const [draft, setDraft] = useState(() => formatRuDate(value));

  useEffect(() => {
    setDraft(formatRuDate(value));
  }, [value]);

  return (
    <div className="prices-date">
      <input
        className="clay-input"
        type="text"
        inputMode="numeric"
        placeholder="дд.мм.гггг"
        autoComplete="off"
        spellCheck={false}
        value={draft}
        disabled={disabled}
        onChange={(event) => {
          const next = maskRuDate(event.target.value);
          setDraft(next);
          const iso = parseRuDate(next);
          if (iso) onChange(iso);
        }}
        onBlur={(event) => {
          const iso = parseRuDate(event.currentTarget.value);
          setDraft(iso ? formatRuDate(iso) : formatRuDate(value));
        }}
      />
      <span className="prices-date-cal" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="14" height="14">
          <rect x="1.5" y="3" width="13" height="11.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M1.5 6.5h13M5 1.5v3M11 1.5v3" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </span>
      <input
        className="prices-date-native"
        type="date"
        value={value}
        disabled={disabled}
        aria-label="Открыть календарь"
        onFocus={() => onPickerToggle?.(true)}
        onChange={(event) => {
          if (event.target.value) onChange(event.target.value);
          onPickerToggle?.(false);
        }}
        onBlur={() => onPickerToggle?.(false)}
      />
    </div>
  );
}

export function PricesAnalyzeControl({
  from,
  to,
  analyzing,
  disabled,
  onFrom,
  onTo,
  onLast30Days,
  onAnalyze,
}: Props) {
  const [customSelected, setCustomSelected] = useState(() => !isLast30Days(from, to));
  const [customOpen, setCustomOpen] = useState(false);
  const customRef = useRef<HTMLDivElement>(null);
  const pickerOpen = useRef(false);
  const last30Active = !customSelected;

  useEffect(() => {
    if (!customOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (pickerOpen.current) return;
      if (!customRef.current?.contains(event.target as Node)) setCustomOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pickerOpen.current) setCustomOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [customOpen]);

  const markCustom = () => {
    setCustomSelected(true);
  };

  const dateInputs = (
    <>
      <RuDateInput
        value={from}
        disabled={analyzing}
        onChange={(value) => {
          markCustom();
          onFrom(value);
        }}
        onPickerToggle={(open) => {
          pickerOpen.current = open;
        }}
      />
      <RuDateInput
        value={to}
        disabled={analyzing}
        onChange={(value) => {
          markCustom();
          onTo(value);
        }}
        onPickerToggle={(open) => {
          pickerOpen.current = open;
        }}
      />
    </>
  );

  return (
    <div className="prices-period">
      <button
        type="button"
        className={`clay-btn clay-btn-secondary${last30Active ? ' is-active' : ''}`}
        aria-pressed={last30Active}
        disabled={analyzing}
        onClick={() => {
          setCustomSelected(false);
          setCustomOpen(false);
          onLast30Days();
        }}
      >
        Последние 30 дней
      </button>
      <div
        ref={customRef}
        className={`prices-analyze-wrap prices-period-custom${customOpen ? ' is-open' : ''}`}
      >
        <button
          type="button"
          className={`clay-btn clay-btn-secondary${customSelected ? ' is-active' : ''}`}
          aria-pressed={customSelected}
          disabled={analyzing}
          aria-expanded={customOpen}
          aria-haspopup="dialog"
          onClick={() => {
            setCustomSelected(true);
            setCustomOpen((open) => !open);
          }}
        >
          <span>Свой период</span>
          <span className="prices-period-custom-dates">{formatRuDate(from)}–{formatRuDate(to)}</span>
        </button>
        <div className="prices-analyze-pop" role="dialog" aria-label="Свой период">
          {dateInputs}
        </div>
      </div>
      <button type="button" className="clay-btn" disabled={disabled || analyzing} onClick={onAnalyze}>
        {analyzing ? 'Считаем…' : 'Анализировать'}
      </button>
    </div>
  );
}
