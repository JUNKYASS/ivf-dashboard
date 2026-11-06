import { toLogicalMarketplaceArticle } from '../stores/articleLogic';
import type { OrderRow } from '../types';

/** Согласовано с backend `BEDDING_ARTICLE_PREFIXES`. */
export const BEDDING_ARTICLE_PREFIXES = ['SHF', 'DC', 'PC'] as const;

export function getMarketplaceArticlePrefix(article: string): string {
  const trimmed = article.trim();
  const dashIndex = trimmed.indexOf('-');
  return (dashIndex === -1 ? trimmed : trimmed.slice(0, dashIndex)).toUpperCase();
}

export function isBeddingArticle(article: string): boolean {
  const prefix = getMarketplaceArticlePrefix(article);
  return (BEDDING_ARTICLE_PREFIXES as readonly string[]).includes(prefix);
}

export function isBeddingOrderRow(row: OrderRow): boolean {
  const logical = toLogicalMarketplaceArticle(row.marketplaceArticle, row.storeId);
  return isBeddingArticle(logical);
}
