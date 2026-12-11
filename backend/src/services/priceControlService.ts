import { OZON_API_BASE_URL } from '../constants';
import type { StoreId } from '../stores/registry';
import { ozonPost, ozonRequestHeaders } from './ozonHttpClient';

/** Верх коридора: ограничение + 7%, граница включительно. */
export const PRICE_CONTROL_UPPER_RATIO = 1.07;

const PRICE_PAGE_LIMIT = 1000;
const MAX_PRICE_PAGES = 20;
const INFO_BATCH_SIZE = 100;

export type PriceControlStatus = 'low' | 'high' | 'no_limit' | 'ok';

export type PriceControlRow = {
  offerId: string;
  productId: number;
  sku: number | null;
  name: string | null;
  price: number;
  minPrice: number | null;
  deviationRub: number | null;
  deviationPercent: number | null;
  status: Exclude<PriceControlStatus, 'ok'>;
};

export type PriceControlMarketplace = 'ozon' | 'wb' | 'ym';

export type PriceControlResponse = {
  storeId: StoreId;
  marketplace: PriceControlMarketplace;
  analyzedAt: string;
  upperRatio: typeof PRICE_CONTROL_UPPER_RATIO;
  totalInSale: number;
  counts: { low: number; high: number; noLimit: number };
  rows: PriceControlRow[];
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

type ProductInfo = {
  offer_id?: string;
  name?: string;
  sku?: number | string;
};

type ProductInfoResponse = {
  items?: ProductInfo[];
  result?: { items?: ProductInfo[] };
};

const STATUS_ORDER: Record<PriceControlRow['status'], number> = {
  low: 0,
  high: 1,
  no_limit: 2,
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

export function classifyOzonPrice(price: number, minPrice: number): PriceControlStatus {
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

export function buildPriceControlRows(items: RawPriceItem[]): PriceControlRow[] {
  const rows: PriceControlRow[] = [];

  for (const item of items) {
    const offerId = item.offer_id?.trim();
    if (!offerId) continue;

    const price = parseMoney(item.price?.price);
    const minPrice = parseMoney(item.price?.min_price);
    const status = classifyOzonPrice(price, minPrice);
    if (status === 'ok') continue;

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

export function applyProductInfo(rows: PriceControlRow[], infos: ProductInfo[]): void {
  const byOffer = new Map<string, ProductInfo>();
  for (const info of infos) {
    const offerId = info.offer_id?.trim();
    if (offerId) byOffer.set(offerId, info);
  }

  for (const row of rows) {
    const info = byOffer.get(row.offerId);
    if (!info) continue;
    const name = info.name?.trim();
    row.name = name || null;
    const sku = typeof info.sku === 'number' ? info.sku : Number(info.sku);
    row.sku = Number.isFinite(sku) && sku > 0 ? sku : null;
  }
}

function countsOf(rows: PriceControlRow[]): PriceControlResponse['counts'] {
  return {
    low: rows.filter((row) => row.status === 'low').length,
    high: rows.filter((row) => row.status === 'high').length,
    noLimit: rows.filter((row) => row.status === 'no_limit').length,
  };
}

export function assemblePriceControl(
  storeId: StoreId,
  items: RawPriceItem[],
  analyzedAt: string,
  marketplace: PriceControlMarketplace = 'ozon',
): PriceControlResponse {
  const rows = buildPriceControlRows(items);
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

async function fetchInSalePrices(clientId: string, apiKey: string): Promise<RawPriceItem[]> {
  const items: RawPriceItem[] = [];
  let cursor = '';
  const headers = ozonRequestHeaders(clientId, apiKey);

  for (let page = 0; page < MAX_PRICE_PAGES; page += 1) {
    const data = await ozonPost<PricesResponse>(
      `${OZON_API_BASE_URL}/v5/product/info/prices`,
      {
        cursor,
        filter: { visibility: 'IN_SALE' },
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

async function attachNames(clientId: string, apiKey: string, rows: PriceControlRow[]): Promise<void> {
  if (rows.length === 0) return;
  const headers = ozonRequestHeaders(clientId, apiKey);

  for (let index = 0; index < rows.length; index += INFO_BATCH_SIZE) {
    const offerIds = rows.slice(index, index + INFO_BATCH_SIZE).map((row) => row.offerId);
    try {
      const data = await ozonPost<ProductInfoResponse>(
        `${OZON_API_BASE_URL}/v3/product/info/list`,
        { offer_id: offerIds, product_id: [], sku: [] },
        headers,
        { timeout: 60_000 },
      );
      applyProductInfo(rows, data.items ?? data.result?.items ?? []);
    } catch {
      // Имя не критично: строка остаётся с артикулом.
    }
  }
}

export async function analyzeOzonPrices(
  storeId: StoreId,
  clientId: string,
  apiKey: string,
): Promise<PriceControlResponse> {
  const items = await fetchInSalePrices(clientId, apiKey);
  const result = assemblePriceControl(storeId, items, new Date().toISOString());
  await attachNames(clientId, apiKey, result.rows);
  return result;
}
