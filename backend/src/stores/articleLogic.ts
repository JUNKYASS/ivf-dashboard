import { getStoreDefinition, type StoreDefinition, type StoreId } from './registry';

export function toLogicalMarketplaceArticle(
  article: string,
  store: StoreDefinition | StoreId,
): string {
  const def = typeof store === 'string' ? getStoreDefinition(store) : store;
  const prefix = def.marketplaceArticlePrefix;
  const trimmed = article.trim();
  if (prefix && trimmed.startsWith(prefix)) {
    return trimmed.slice(prefix.length);
  }
  return trimmed;
}
