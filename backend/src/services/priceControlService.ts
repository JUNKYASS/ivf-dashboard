import { OZON_API_BASE_URL } from '../constants';
import type { StoreId } from '../stores/registry';
import type { ElasticCandidateFit, PriceActionRef, PriceBoost } from './ozonActionsBoost';
import { ozonPost, ozonRequestHeaders } from './ozonHttpClient';

/** Верх коридора: ограничение + 7%, граница включительно. */
export const PRICE_CONTROL_UPPER_RATIO = 1.07;

const PRICE_PAGE_LIMIT = 1000;
const MAX_PRICE_PAGES = 20;
const IN_SALE_PAGE_LIMIT = 1000;
const MAX_IN_SALE_PAGES = 200;

export type PriceControlStatus = 'low' | 'high' | 'no_limit' | 'ok' | 'raise';

export type PriceControlRow = {
  offerId: string;
  productId: number;
  sku: number | null;
  name: string | null;
  price: number;
  minPrice: number | null;
  deviationRub: number | null;
  deviationPercent: number | null;
  status: PriceControlStatus;
  inSale?: boolean;
  boost?: PriceBoost | null;
  actions?: PriceActionRef[];
  elasticFit?: ElasticCandidateFit | null;
};

export type PriceControlMarketplace = 'ozon' | 'wb' | 'ym';

export type PriceControlResponse = {
  storeId: StoreId;
  marketplace: PriceControlMarketplace;
  analyzedAt: string;
  upperRatio: typeof PRICE_CONTROL_UPPER_RATIO;
  totalInSale: number;
  counts: { low: number; high: number; noLimit: number; raise: number };
  rows: PriceControlRow[];
  /** Сколько offerId «в продаже» вернул маркетплейс (не только строки с отклонением цены). */
  inSaleOfferTotal?: number;
  inSaleStatus?: 'ok' | 'unavailable';
  inSaleError?: string | null;
  boostStatus?: 'ok' | 'unavailable';
  boostError?: string | null;
};

export type RawPriceItem = {
  product_id?: number;
  offer_id?: string;
  price?: {
    price?: number | string;
    min_price?: number | string;
  };
};

type PricesResponse = {
  items?: RawPriceItem[];
  cursor?: string;
};

const STATUS_ORDER: Record<PriceControlRow['status'], number> = {
  raise: 0,
  low: 1,
  high: 2,
  no_limit: 3,
  ok: 4,
};

function parseMoney(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundPercent(value: number): number {
  return Math.round(value * 10) / 10;
}

export function classifyOzonPrice(price: number, minPrice: number): Exclude<PriceControlStatus, 'raise'> {
  const priceK = Math.round(price * 100);
  const minK = Math.round(minPrice * 100);
  if (priceK <= 0 || minK <= 0) return 'no_limit';
  if (priceK < minK) return 'low';
  const upperK = Math.round(minK * PRICE_CONTROL_UPPER_RATIO);
  if (priceK > upperK) return 'high';
  return 'ok';
}

export function comparePriceControlRows(left: PriceControlRow, right: PriceControlRow): number {
  const statusDiff = STATUS_ORDER[left.status] - STATUS_ORDER[right.status];
  if (statusDiff !== 0) return statusDiff;
  if (left.status === 'no_limit') {
    return left.offerId.localeCompare(right.offerId, 'ru');
  }
  const leftAbs = Math.abs(Math.round((left.price - (left.minPrice ?? 0)) * 100));
  const rightAbs = Math.abs(Math.round((right.price - (right.minPrice ?? 0)) * 100));
  if (rightAbs !== leftAbs) return rightAbs - leftAbs;
  return left.offerId.localeCompare(right.offerId, 'ru');
}

export function buildPriceControlRows(items: RawPriceItem[], keepOk = false): PriceControlRow[] {
  const rows: PriceControlRow[] = [];

  for (const item of items) {
    const offerId = item.offer_id?.trim();
    if (!offerId) continue;

    const price = parseMoney(item.price?.price);
    const minPrice = parseMoney(item.price?.min_price);
    const status = classifyOzonPrice(price, minPrice);
    if (status === 'ok' && !keepOk) continue;

    const limited = status !== 'no_limit';
    rows.push({
      offerId,
      productId: item.product_id ?? 0,
      sku: null,
      name: null,
      price,
      minPrice: limited ? minPrice : null,
      deviationRub: limited ? roundMoney(price - minPrice) : null,
      deviationPercent: limited ? roundPercent(((price - minPrice) / minPrice) * 100) : null,
      status,
    });
  }

  rows.sort(comparePriceControlRows);
  return rows;
}

export function countInSale(items: RawPriceItem[]): number {
  return items.filter((item) => item.offer_id?.trim()).length;
}

export function appendPublishedInSaleOkRows(
  rows: PriceControlRow[],
  items: RawPriceItem[],
  published: ReadonlySet<string>,
): PriceControlRow[] {
  const existing = new Set(rows.map((row) => row.offerId.trim()));
  const extra: PriceControlRow[] = [];

  for (const item of items) {
    const offerId = item.offer_id?.trim();
    if (!offerId || !published.has(offerId) || existing.has(offerId)) continue;

    const price = parseMoney(item.price?.price);
    const minPrice = parseMoney(item.price?.min_price);
    const status = classifyOzonPrice(price, minPrice);
    if (status !== 'ok') continue;

    extra.push({
      offerId,
      productId: item.product_id ?? 0,
      sku: null,
      name: null,
      price,
      minPrice,
      deviationRub: 0,
      deviationPercent: 0,
      status: 'ok',
    });
    existing.add(offerId);
  }

  if (extra.length === 0) return rows;
  return [...rows, ...extra].sort(comparePriceControlRows);
}

export function applyInSaleAvailability(
  result: PriceControlResponse,
  sale: { ok: true; offerIds: Iterable<string> } | { ok: false; error: unknown },
  unavailableMessage: string,
): void {
  if (sale.ok) {
    const onSale = new Set<string>();
    for (const offerId of sale.offerIds) {
      const key = offerId.trim();
      if (key) onSale.add(key);
    }
    markInSale(result.rows, onSale);
    result.inSaleOfferTotal = onSale.size;
    result.inSaleStatus = 'ok';
    result.inSaleError = null;
    return;
  }
  markInSale(result.rows, []);
  result.inSaleOfferTotal = undefined;
  result.inSaleStatus = 'unavailable';
  const { error } = sale;
  result.inSaleError = error instanceof Error ? error.message : unavailableMessage;
}

export function markInSale(rows: { offerId: string; inSale?: boolean }[], offerIds: Iterable<string>): void {
  const onSale = new Set<string>();
  for (const offerId of offerIds) {
    const key = offerId.trim();
    if (key) onSale.add(key);
  }
  for (const row of rows) {
    row.inSale = onSale.has(row.offerId.trim());
  }
}

function countsOf(rows: PriceControlRow[]): PriceControlResponse['counts'] {
  return {
    low: rows.filter((row) => row.status === 'low').length,
    high: rows.filter((row) => row.status === 'high').length,
    noLimit: rows.filter((row) => row.status === 'no_limit').length,
    raise: rows.filter((row) => row.boost?.signal === 'raise').length,
  };
}

export function assemblePriceControl(
  storeId: StoreId,
  items: RawPriceItem[],
  analyzedAt: string,
  marketplace: PriceControlMarketplace = 'ozon',
): PriceControlResponse {
  const rows = buildPriceControlRows(items, marketplace === 'ozon');
  return {
    storeId,
    marketplace,
    analyzedAt,
    upperRatio: PRICE_CONTROL_UPPER_RATIO,
    totalInSale: countInSale(items),
    counts: countsOf(rows),
    rows,
  };
}

async function fetchOzonPrices(clientId: string, apiKey: string): Promise<RawPriceItem[]> {
  const items: RawPriceItem[] = [];
  let cursor = '';
  const headers = ozonRequestHeaders(clientId, apiKey);

  for (let page = 0; page < MAX_PRICE_PAGES; page += 1) {
    const data = await ozonPost<PricesResponse>(
      `${OZON_API_BASE_URL}/v5/product/info/prices`,
      {
        cursor,
        filter: { visibility: 'ALL' },
        limit: PRICE_PAGE_LIMIT,
      },
      headers,
      { timeout: 60_000 },
    );
    const pageItems = data.items ?? [];
    items.push(...pageItems);

    const next = data.cursor?.trim() ?? '';
    if (!next || next === cursor || pageItems.length === 0) {
      return items;
    }
    if (page === MAX_PRICE_PAGES - 1) {
      throw new Error('Ozon вернул слишком много страниц цен. Анализ остановлен.');
    }
    cursor = next;
  }

  return items;
}

type OzonListItem = {
  offer_id?: string;
};

type OzonProductListResponse = {
  result?: {
    items?: OzonListItem[];
    last_id?: string;
  };
};

async function fetchInSaleOfferIds(clientId: string, apiKey: string): Promise<Set<string>> {
  const offerIds = new Set<string>();
  let lastId = '';
  const headers = ozonRequestHeaders(clientId, apiKey);

  for (let page = 0; page < MAX_IN_SALE_PAGES; page += 1) {
    const data = await ozonPost<OzonProductListResponse>(
      `${OZON_API_BASE_URL}/v3/product/list`,
      {
        filter: { visibility: 'IN_SALE' },
        last_id: lastId,
        limit: IN_SALE_PAGE_LIMIT,
      },
      headers,
      { timeout: 60_000 },
    );
    const items = data.result?.items ?? [];
    for (const item of items) {
      const offerId = item.offer_id?.trim();
      if (offerId) offerIds.add(offerId);
    }

    const nextLastId = data.result?.last_id?.trim() ?? '';
    const done = items.length === 0 || !nextLastId || nextLastId === lastId || items.length < IN_SALE_PAGE_LIMIT;
    if (done) return offerIds;
    if (page === MAX_IN_SALE_PAGES - 1) {
      throw new Error('Ozon вернул слишком много страниц товаров в продаже.');
    }
    lastId = nextLastId;
  }

  return offerIds;
}

export async function analyzeOzonPrices(
  storeId: StoreId,
  clientId: string,
  apiKey: string,
): Promise<PriceControlResponse> {
  const saleTask = fetchInSaleOfferIds(clientId, apiKey)
    .then((offerIds) => ({ ok: true as const, offerIds }))
    .catch((error: unknown) => ({ ok: false as const, error }));
  const items = await fetchOzonPrices(clientId, apiKey);
  const result = assemblePriceControl(storeId, items, new Date().toISOString());
  const sale = await saleTask;

  applyInSaleAvailability(result, sale, 'Не удалось получить товары в продаже');

  return result;
}
