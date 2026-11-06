import fs from 'fs';
import path from 'path';
import type { StoreId } from '../stores/registry';
import { storePaths } from '../stores/storePaths';

export type PrintedMarketplace = 'ozon' | 'wb' | 'ym';

/** Заказы в stickers — окно 30 дней; TTL с запасом на «забыли нажать generate». */
export const PRINTED_LABELS_TTL_DAYS = 45;

const PRINTED_LABELS_TTL_MS = PRINTED_LABELS_TTL_DAYS * 24 * 60 * 60 * 1000;

type PrintedLabelsStore = {
  ozon: Record<string, string>;
  wb: Record<string, string>;
  ym: Record<string, string>;
};

function emptyStore(): PrintedLabelsStore {
  return { ozon: {}, wb: {}, ym: {} };
}

function readStore(storeId: StoreId): PrintedLabelsStore {
  const filePath = storePaths(storeId).printedLabels;
  if (!fs.existsSync(filePath)) return emptyStore();

  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PrintedLabelsStore>;
    return {
      ozon: parsed.ozon ?? {},
      wb: parsed.wb ?? {},
      ym: parsed.ym ?? {},
    };
  } catch {
    return emptyStore();
  }
}

function writeStore(storeId: StoreId, store: PrintedLabelsStore): void {
  const filePath = storePaths(storeId).printedLabels;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf-8');
}

export function isExpiredPrintedAt(printedAt: string, nowMs = Date.now()): boolean {
  const ts = Date.parse(printedAt);
  if (Number.isNaN(ts)) return true;
  return nowMs - ts > PRINTED_LABELS_TTL_MS;
}

function pruneExpiredBucket(bucket: Record<string, string>, nowMs = Date.now()): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [id, printedAt] of Object.entries(bucket)) {
    if (!isExpiredPrintedAt(printedAt, nowMs)) {
      next[id] = printedAt;
    }
  }
  return next;
}

/** Удаляет записи старше TTL в обоих маркетплейсах. */
export function pruneExpiredEntries(store: PrintedLabelsStore, nowMs = Date.now()): void {
  store.ozon = pruneExpiredBucket(store.ozon, nowMs);
  store.wb = pruneExpiredBucket(store.wb, nowMs);
  store.ym = pruneExpiredBucket(store.ym, nowMs);
}

export function isPrinted(
  storeId: StoreId,
  marketplace: PrintedMarketplace,
  id: string,
): boolean {
  const store = readStore(storeId);
  const printedAt = store[marketplace][id.trim()];
  if (!printedAt) return false;
  return !isExpiredPrintedAt(printedAt);
}

export function markPrinted(
  storeId: StoreId,
  marketplace: PrintedMarketplace,
  ids: string[],
): void {
  const uniqueIds = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (uniqueIds.length === 0) return;

  const store = readStore(storeId);
  pruneExpiredEntries(store);
  const now = new Date().toISOString();
  for (const id of uniqueIds) {
    store[marketplace][id] = now;
  }
  writeStore(storeId, store);
}

export function pruneMarketplace(
  storeId: StoreId,
  marketplace: PrintedMarketplace,
  currentIds: string[],
): void {
  const current = new Set(currentIds.map((id) => id.trim()).filter(Boolean));
  const store = readStore(storeId);
  pruneExpiredEntries(store);

  const next: Record<string, string> = {};
  for (const [id, printedAt] of Object.entries(store[marketplace])) {
    if (current.has(id) && !isExpiredPrintedAt(printedAt)) {
      next[id] = printedAt;
    }
  }

  store[marketplace] = next;
  writeStore(storeId, store);
}

export function filterUnprinted(
  storeId: StoreId,
  marketplace: PrintedMarketplace,
  ids: string[],
): string[] {
  const store = readStore(storeId);
  const nowMs = Date.now();
  return ids.filter((id) => {
    const printedAt = store[marketplace][id.trim()];
    if (!printedAt) return true;
    return isExpiredPrintedAt(printedAt, nowMs);
  });
}
