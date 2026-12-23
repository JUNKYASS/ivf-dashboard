export function sortCatalogArticles(articles: string[]): string[] {
  return [...articles].sort((a, b) => a.localeCompare(b, 'ru'));
}
