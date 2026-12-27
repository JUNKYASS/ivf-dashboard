import { OZON_API_BASE_URL } from '../../constants';
import type { StoreId } from '../../stores/registry';
import { getStoreCredentials } from '../marketplaceEnvService';
import { ozonPost, ozonRequestHeaders } from '../ozonHttpClient';
import { pickOzonSkuFromInfo } from '../ozonSkuResolver';
import { parseFamilyKey } from './pricesFamily';
import type { OzonAccrual } from './ozonAccrualAggregate';
import { median } from './ozonAccrualAggregate';

const LIST_LIMIT = 1000;
const INFO_BATCH = 100;
const MAX_LIST_PAGES = 50;
const MAX_PRICE_PAGES = 20;
const MAX_DAY_PAGES = 80;
const MAX_RANGE_DAYS = 62;

export type FamilyMarketSnapshot = {
  skuToOffer: Map<number, string>;
  cardPrices: Map<string, number[]>;
};

type ProductListResponse = {
  result?: { items?: Array<{ product_id?: number; offer_id?: string }>; last_id?: string };
};

type ProductInfo = {
  offer_id?: string;
  sku?: number;
  sources?: Array<{ sku?: number }>;
};

type ProductInfoListResponse = {
  items?: ProductInfo[];
  result?: { items?: ProductInfo[] };
};

type PricesResponse = {
  items?: Array<{ offer_id?: string; price?: { price?: number | string } }>;
  cursor?: string;
};

type AccrualDayResponse = {
  accruals?: OzonAccrual[];
  last_id?: string;
  result?: { accruals?: OzonAccrual[]; last_id?: string };
};

function parsePrice(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function eachIsoDay(from: string, to: string): string[] {
  const days: string[] = [];
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime()) || cursor > end) {
    throw new Error('Некорректный период анализа');
  }
  while (cursor <= end) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  if (days.length > MAX_RANGE_DAYS) {
    throw new Error(`Период больше ${MAX_RANGE_DAYS} дней`);
  }
  return days;
}

function requireTkOzonCredentials(storeId: StoreId): { clientId: string; apiKey: string } {
  const credentials = getStoreCredentials(storeId);
  if (!credentials.ozonClientId || !credentials.ozonApiKey) {
    throw new Error('Не заданы ключи Ozon для кабинета');
  }
  return { clientId: credentials.ozonClientId, apiKey: credentials.ozonApiKey };
}

async function fetchOfferIds(clientId: string, apiKey: string): Promise<string[]> {
  const offerIds: string[] = [];
  let lastId = '';
  const headers = ozonRequestHeaders(clientId, apiKey);
  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const data = await ozonPost<ProductListResponse>(
      `${OZON_API_BASE_URL}/v3/product/list`,
      { filter: { visibility: 'ALL' }, last_id: lastId, limit: LIST_LIMIT },
      headers,
      { timeout: 60_000 },
    );
    const items = data.result?.items ?? [];
    for (const item of items) {
      const offerId = item.offer_id?.trim();
      if (offerId) offerIds.push(offerId);
    }
    const next = data.result?.last_id?.trim() ?? '';
    if (!next || next === lastId || items.length === 0 || items.length < LIST_LIMIT) break;
    lastId = next;
  }
  return [...new Set(offerIds)];
}

async function fetchSkuMap(
  clientId: string,
  apiKey: string,
  offerIds: string[],
): Promise<Map<number, string>> {
  const skuToOffer = new Map<number, string>();
  const headers = ozonRequestHeaders(clientId, apiKey);
  for (let i = 0; i < offerIds.length; i += INFO_BATCH) {
    const batch = offerIds.slice(i, i + INFO_BATCH);
    const data = await ozonPost<ProductInfoListResponse>(
      `${OZON_API_BASE_URL}/v3/product/info/list`,
      { offer_id: batch, product_id: [], sku: [] },
      headers,
      { timeout: 60_000 },
    );
    const items = data.items ?? data.result?.items ?? [];
    for (const item of items) {
      const offerId = item.offer_id?.trim();
      const sku = pickOzonSkuFromInfo(item);
      if (offerId && sku) skuToOffer.set(sku, offerId);
    }
  }
  return skuToOffer;
}

async function fetchCardPrices(
  clientId: string,
  apiKey: string,
): Promise<Map<string, number[]>> {
  const cardPrices = new Map<string, number[]>();
  let cursor = '';
  const headers = ozonRequestHeaders(clientId, apiKey);
  for (let page = 0; page < MAX_PRICE_PAGES; page += 1) {
    const data = await ozonPost<PricesResponse>(
      `${OZON_API_BASE_URL}/v5/product/info/prices`,
      { cursor, filter: { visibility: 'ALL' }, limit: 1000 },
      headers,
      { timeout: 60_000 },
    );
    const items = data.items ?? [];
    for (const item of items) {
      const familyKey = parseFamilyKey(item.offer_id);
      const price = parsePrice(item.price?.price);
      if (!familyKey || price == null || price <= 0) continue;
      const list = cardPrices.get(familyKey) ?? [];
      list.push(price);
      cardPrices.set(familyKey, list);
    }
    const next = data.cursor?.trim() ?? '';
    if (!next || next === cursor || items.length === 0) break;
    cursor = next;
  }
  return cardPrices;
}

async function fetchDayAccruals(
  clientId: string,
  apiKey: string,
  date: string,
): Promise<OzonAccrual[]> {
  const items: OzonAccrual[] = [];
  let lastId = '';
  const headers = ozonRequestHeaders(clientId, apiKey);
  for (let page = 0; page < MAX_DAY_PAGES; page += 1) {
    const data = await ozonPost<AccrualDayResponse>(
      `${OZON_API_BASE_URL}/v1/finance/accrual/by-day`,
      { date, last_id: lastId },
      headers,
      { timeout: 60_000 },
    );
    const chunk = data.accruals ?? data.result?.accruals ?? [];
    items.push(...chunk);
    const next = (data.last_id ?? data.result?.last_id ?? '').trim();
    if (!next || next === lastId || chunk.length === 0) break;
    lastId = next;
  }
  return items;
}

export async function fetchOzonMarketSnapshot(storeId: StoreId): Promise<FamilyMarketSnapshot> {
  const { clientId, apiKey } = requireTkOzonCredentials(storeId);
  const offerIds = await fetchOfferIds(clientId, apiKey);
  const skuToOffer = await fetchSkuMap(clientId, apiKey, offerIds);
  const cardPrices = await fetchCardPrices(clientId, apiKey);
  return { skuToOffer, cardPrices };
}

export async function fetchOzonAccrualsForRange(
  storeId: StoreId,
  from: string,
  to: string,
): Promise<OzonAccrual[]> {
  const { clientId, apiKey } = requireTkOzonCredentials(storeId);
  const accruals: OzonAccrual[] = [];
  for (const date of eachIsoDay(from, to)) {
    const day = await fetchDayAccruals(clientId, apiKey, date);
    accruals.push(...day);
  }
  return accruals;
}

export function cardPriceMedian(cardPrices: Map<string, number[]>, familyKey: string): number | null {
  return median(cardPrices.get(familyKey) ?? []);
}
