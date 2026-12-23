/** Дата заказа МП: ISO или ЯМ `DD-MM-YYYY HH:mm:ss`. */
export function parseMpDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const iso = Date.parse(trimmed);
  if (!Number.isNaN(iso) && !/^\d{2}-\d{2}-\d{4}/.test(trimmed)) {
    return new Date(iso);
  }

  const match = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!match) {
    return Number.isNaN(iso) ? null : new Date(iso);
  }

  // ЯМ отдаёт локальное время кабинета без зоны — считаем Москву (UTC+3).
  return new Date(
    Date.UTC(
      Number(match[3]),
      Number(match[2]) - 1,
      Number(match[1]),
      Number(match[4] ?? 0) - 3,
      Number(match[5] ?? 0),
      Number(match[6] ?? 0),
    ),
  );
}

export function toIsoOrNull(value: string | null | undefined): string | null {
  const date = parseMpDate(value);
  return date ? date.toISOString() : null;
}
