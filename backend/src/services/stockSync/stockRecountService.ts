import { normalizeArticle } from '../mappingLookupService';
import { addStockItem, applyStockExcel, parseStockExcelRows, setPhysicalStock } from './stockLedgerService';
import { ingestOrdersOnly, refreshChannelRefs } from './stockSyncEngine';
import { listItems } from './stockRepository';

export async function recountArticle(
  articleRaw: string,
  onHand: number,
  reason: 'set' | 'excel',
): Promise<{ article: string; onHand: number; created: boolean }> {
  const article = articleRaw.trim();
  await addStockItem(article);
  await ingestOrdersOnly();
  const result = await setPhysicalStock(article, onHand, reason);
  if (result.created) await refreshChannelRefs(true);
  return result;
}

export async function recountExcel(buffer: Buffer): Promise<{
  updated: number;
  created: number;
  articles: string[];
}> {
  const parsed = parseStockExcelRows(buffer);
  const known = await listItems();
  for (const row of parsed) {
    const match = known.find((item) => normalizeArticle(item.article) === normalizeArticle(row.article));
    await addStockItem(match?.article ?? row.article);
  }
  await ingestOrdersOnly();
  const result = await applyStockExcel(buffer);
  await refreshChannelRefs(true);
  return result;
}

export async function addArticles(articles: string[]): Promise<string[]> {
  const added: string[] = [];
  for (const raw of articles) {
    const article = raw.trim();
    if (!article) continue;
    added.push(await addStockItem(article));
  }
  if (added.length > 0) await refreshChannelRefs(true);
  return added;
}
