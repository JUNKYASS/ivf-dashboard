import fs from 'fs';
import type { StockRow } from '../types';
import { getStoreDefinition, type StoreId } from './registry';
import { storePaths } from './storePaths';

/** Единственный mapping на диске — IVF; ТК получает префикс артикула в рантайме. */
export function sharedMappingPath(): string {
  return storePaths('ivf').mapping;
}

export function sharedMappingExists(): boolean {
  return fs.existsSync(sharedMappingPath());
}

export function marketplaceArticleForStore(article: string, storeId: StoreId): string {
  const prefix = getStoreDefinition(storeId).marketplaceArticlePrefix;
  const trimmed = article.trim();
  if (!prefix) return trimmed;
  if (trimmed.startsWith(prefix)) return trimmed;
  return `${prefix}${trimmed}`;
}

export function withStoreMarketplaceArticlesOnStockRows(
  rows: StockRow[],
  storeId: StoreId,
): StockRow[] {
  const prefix = getStoreDefinition(storeId).marketplaceArticlePrefix;
  if (!prefix) return rows;
  return rows.map((row) => {
    const article = row[0];
    if (article == null) return row;
    return [marketplaceArticleForStore(String(article), storeId), row[1], row[2]];
  });
}

export function removeRedundantTkMappingFile(): void {
  const tkMapping = storePaths('tk').mapping;
  if (!fs.existsSync(tkMapping)) return;
  try {
    fs.unlinkSync(tkMapping);
  } catch {
    // файл мог быть заблокирован — не критично, читаем IVF
  }
}