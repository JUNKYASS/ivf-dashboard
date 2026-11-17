import {
  BEDDING_ARTICLE_PREFIXES,
  ORDER_GROUP_KEYS,
  SUPPLIER_PREFIX_CONFIG,
  UNMAPPED_MARKETPLACE_PREFIXES,
  type OrderGroupKey,
} from '../constants';
import { classifyFabricSaleType, parseFabricLengthMeters } from './fabricSaleTypeService';
import { getArticlePrefix } from './mappingLookupService';

/** Артикулы ТК: `2GT-…` сортируются как `GT-…` */
const TK_ARTICLE_PREFIX = /^2(?=[A-Za-z])/;
const BEDDING_SIZE_PATTERN = /^(\d{4,6})/;

const SORT_TIER = { cut: 0, roll: 1, bedding: 2, other: 3 } as const;

type StickerSortKey = {
  article: string;
  tier: (typeof SORT_TIER)[keyof typeof SORT_TIER];
  length: number;
  group: number;
  suffix: string;
  size: number;
};

function normalizeSortArticle(article: string): string {
  return article.trim().replace(TK_ARTICLE_PREFIX, '');
}

function isBeddingArticle(article: string): boolean {
  const prefix = getArticlePrefix(article);
  return (BEDDING_ARTICLE_PREFIXES as readonly string[]).includes(prefix);
}

function isForcedUnmappedArticle(article: string): boolean {
  const prefix = getArticlePrefix(article);
  return (UNMAPPED_MARKETPLACE_PREFIXES as readonly string[]).includes(prefix);
}

export function resolveStickerGroupKey(article: string): OrderGroupKey {
  if (isBeddingArticle(article)) return 'bedding';
  if (isForcedUnmappedArticle(article)) return 'unmapped';

  const prefix = getArticlePrefix(article);
  const supplier = SUPPLIER_PREFIX_CONFIG[prefix];
  if (supplier) return supplier.key as OrderGroupKey;

  return 'unmapped';
}

function articleSegments(article: string): string[] {
  return article
    .split('-')
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function beddingSize(segments: string[]): number {
  const middle = segments.slice(1, -1);
  const last = segments.at(-1) ?? '';
  for (const segment of [...middle, last]) {
    const match = BEDDING_SIZE_PATTERN.exec(segment);
    if (match?.[1]) return Number.parseInt(match[1], 10);
  }
  return Number.POSITIVE_INFINITY;
}

function buildSortKey(rawArticle: string): StickerSortKey {
  const article = normalizeSortArticle(rawArticle);
  const group = ORDER_GROUP_KEYS.indexOf(resolveStickerGroupKey(article));
  const base = { article: rawArticle.trim(), length: 0, group, suffix: '', size: 0 };

  const saleType = classifyFabricSaleType(article);
  if (saleType) {
    return {
      ...base,
      tier: SORT_TIER[saleType],
      length: parseFabricLengthMeters(article) ?? Number.POSITIVE_INFINITY,
    };
  }

  if (isBeddingArticle(article)) {
    const segments = articleSegments(article);
    return {
      ...base,
      tier: SORT_TIER.bedding,
      suffix: segments.at(-1) ?? '',
      size: beddingSize(segments),
    };
  }

  return { ...base, tier: SORT_TIER.other };
}

function compareNumbers(left: number, right: number): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, 'en', { sensitivity: 'base' });
}

function compareSortKeys(a: StickerSortKey, b: StickerSortKey): number {
  return (
    compareNumbers(a.tier, b.tier) ||
    compareNumbers(a.length, b.length) ||
    compareNumbers(a.group, b.group) ||
    compareText(a.suffix, b.suffix) ||
    compareNumbers(a.size, b.size) ||
    compareText(a.article, b.article)
  );
}

export function sortByProductType<T>(items: T[], getArticle: (item: T) => string): T[] {
  return items
    .map((item) => ({ item, key: buildSortKey(getArticle(item)) }))
    .sort((left, right) => compareSortKeys(left.key, right.key))
    .map(({ item }) => item);
}
