export function catalogColorName(article: string): string {
  const trimmed = article.trim();
  const dash = trimmed.lastIndexOf('-');
  return dash >= 0 ? trimmed.slice(dash + 1) : trimmed;
}

export function sortCatalogArticles(articles: string[]): string[] {
  return [...articles].sort((a, b) => {
    const byColor = catalogColorName(a).localeCompare(catalogColorName(b), 'ru');
    if (byColor !== 0) return byColor;
    return a.localeCompare(b, 'ru');
  });
}
