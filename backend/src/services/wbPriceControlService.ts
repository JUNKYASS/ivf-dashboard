import * as XLSX from 'xlsx';
import type { StoreId } from '../stores/registry';
import { normalizeArticle } from './mappingLookupService';
import {
  applyInSaleAvailability,
  assemblePriceControl,
  type PriceControlResponse,
  type PriceControlRow,
  type RawPriceItem,
} from './priceControlService';
import { fetchWbVendorCodesOnSale, getWbTitlesCache } from './wbTitlesCacheService';

const SELLER_ARTICLE_HEADER = 'артикул продавца';
const WB_ARTICLE_HEADER = 'артикул wb';
const DISCOUNTED_PRICE_HEADER = 'цена со скидкой';
const CURRENT_MIN_HEADER = 'текущая минимальная цена для применения скидки по автоакции';

export type WbSheetPrice = {
  offerId: string;
  nmId: number | null;
  price: number;
  minPrice: number;
};

function headerText(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function parseWbPriceCell(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const text = String(value ?? '').split('(')[0]?.trim() ?? '';
  if (!text) return null;
  const parsed = Number(text.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseNmId(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  const text = String(value ?? '').trim();
  if (!/^\d+$/.test(text)) return null;
  const parsed = Number(text);
  return parsed > 0 ? parsed : null;
}

export function parseWbPriceSheet(buffer: Buffer): WbSheetPrice[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ''];
  if (!sheet) {
    throw new Error('В Excel нет листа с ценами');
  }

  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as unknown[][];
  const headerIndex = rows.findIndex((row) => {
    const headers = row.map(headerText);
    return headers.includes(SELLER_ARTICLE_HEADER)
      && headers.includes(DISCOUNTED_PRICE_HEADER)
      && headers.some((header) => header.startsWith(CURRENT_MIN_HEADER));
  });
  if (headerIndex < 0) {
    throw new Error(
      'В файле нет колонки «Артикул продавца», «Цена со скидкой» или «Текущая минимальная цена для применения скидки по автоакции»',
    );
  }

  const headers = rows[headerIndex].map(headerText);
  const articleIndex = headers.indexOf(SELLER_ARTICLE_HEADER);
  const priceIndex = headers.indexOf(DISCOUNTED_PRICE_HEADER);
  const minIndex = headers.findIndex((header) => header.startsWith(CURRENT_MIN_HEADER));
  const nmIndex = headers.indexOf(WB_ARTICLE_HEADER);
  const parsed: WbSheetPrice[] = [];
  const seen = new Set<string>();

  for (const row of rows.slice(headerIndex + 1)) {
    const offerId = String(row[articleIndex] ?? '').trim();
    if (!offerId) continue;
    const key = normalizeArticle(offerId);
    if (seen.has(key)) continue;
    seen.add(key);
    parsed.push({
      offerId,
      nmId: nmIndex >= 0 ? parseNmId(row[nmIndex]) : null,
      price: parseWbPriceCell(row[priceIndex]) ?? 0,
      minPrice: parseWbPriceCell(row[minIndex]) ?? 0,
    });
  }

  return parsed;
}

export function wbSheetToPriceItems(rows: WbSheetPrice[]): RawPriceItem[] {
  return rows.map((row) => ({
    offer_id: row.offerId,
    product_id: row.nmId ?? 0,
    price: {
      price: row.price,
      min_price: row.minPrice,
    },
  }));
}

function attachWbNames(storeId: StoreId, rows: PriceControlRow[]): void {
  const cache = getWbTitlesCache(storeId);
  for (const row of rows) {
    row.sku = row.productId > 0 ? row.productId : null;
    const title = cache.byArticle[normalizeArticle(row.offerId)]
      ?? (row.sku ? cache.byNmId[String(row.sku)] : undefined);
    row.name = title?.trim() || null;
  }
}

export async function analyzeWbPrices(
  storeId: StoreId,
  file: Buffer,
  apiToken: string,
): Promise<PriceControlResponse> {
  const saleTask = fetchWbVendorCodesOnSale(apiToken)
    .then((offerIds) => ({ ok: true as const, offerIds }))
    .catch((error: unknown) => ({ ok: false as const, error }));

  const result = assemblePriceControl(
    storeId,
    wbSheetToPriceItems(parseWbPriceSheet(file)),
    new Date().toISOString(),
    'wb',
  );
  attachWbNames(storeId, result.rows);

  const sale = await saleTask;
  applyInSaleAvailability(
    result,
    sale,
    'Не удалось получить карточки WB (Content API)',
  );

  return result;
}
