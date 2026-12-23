import { normalizeArticle } from '../mappingLookupService';
import { readWorkbookBuffer, sheetToMatrix, stringToInt } from '../parserUtils';
import {
  getItem,
  insertItem,
  listItems,
  markShippedApplied,
  recordCount,
  StockStorageError,
  updateItemFields,
} from './stockRepository';

export type CountResult = {
  article: string;
  onHand: number;
  created: boolean;
};

function assertQty(value: number): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new StockStorageError('Остаток должен быть целым числом не меньше 0');
  }
}

export async function addStockItem(articleRaw: string, title: string | null = null): Promise<string> {
  const article = articleRaw.trim();
  if (!article) throw new StockStorageError('Укажите артикул');
  await insertItem(article, title);
  return article;
}

/**
 * Пересчёт полки. Вызывающий код сначала подтягивает заказы,
 * затем baseline помечает уже отгруженное без списания.
 */
export async function setPhysicalStock(
  articleRaw: string,
  onHand: number,
  reason: 'set' | 'excel',
): Promise<CountResult> {
  assertQty(onHand);
  const article = articleRaw.trim();
  if (!article) throw new StockStorageError('Укажите артикул');

  const existing = await getItem(article);
  const created = !existing;
  if (created) await insertItem(article, null);

  await markShippedApplied(article);
  await recordCount(article, onHand, reason);
  return { article, onHand, created };
}

export async function setItemBuffer(article: string, buffer: number | null): Promise<void> {
  if (buffer !== null && (!Number.isInteger(buffer) || buffer < 0)) {
    throw new StockStorageError('Запас должен быть целым числом не меньше 0');
  }
  await updateItemFields(article, { buffer });
}

export function parseStockExcelRows(buffer: Buffer): Array<{ article: string; qty: number }> {
  const workbook = readWorkbookBuffer(buffer);
  const rows = sheetToMatrix(workbook);
  const parsed: Array<{ article: string; qty: number }> = [];

  for (const row of rows) {
    const article = String(row[0] ?? '').trim();
    if (!article || article.toLowerCase() === 'артикул') continue;
    const qtyRaw = row[1];
    if (qtyRaw === null || qtyRaw === undefined || qtyRaw === '') continue;
    const qty = stringToInt(qtyRaw);
    if (!Number.isInteger(qty) || qty < 0) {
      throw new StockStorageError(`Некорректное количество для ${article}`);
    }
    parsed.push({ article, qty });
  }

  if (parsed.length === 0) {
    throw new StockStorageError('В файле нет строк с артикулом и количеством');
  }
  return parsed;
}

export async function applyStockExcel(buffer: Buffer): Promise<{
  updated: number;
  created: number;
  articles: string[];
}> {
  const parsed = parseStockExcelRows(buffer);
  let created = 0;
  let updated = 0;
  const articles: string[] = [];

  for (const row of parsed) {
    const known = (await listItems()).find(
      (item) => normalizeArticle(item.article) === normalizeArticle(row.article),
    );
    const result = await setPhysicalStock(known?.article ?? row.article, row.qty, 'excel');
    articles.push(result.article);
    if (result.created) created += 1;
    else updated += 1;
  }

  return { updated, created, articles };
}
