import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

let tmpDir = '';
let printedLabels: typeof import('./printedLabelsService');
const storeId = 'ivf' as const;

function printedLabelsPath(): string {
  return path.join(tmpDir, 'stores', storeId, 'printed-labels.json');
}

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'printed-labels-'));
  fs.mkdirSync(path.join(tmpDir, 'stores', storeId), { recursive: true });
  process.env.STORAGE_DIR = tmpDir;
  printedLabels = await import('./printedLabelsService');
});

after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('markPrinted and isPrinted', () => {
  assert.equal(printedLabels.isPrinted(storeId, 'ozon', '70679248-0294-7'), false);
  printedLabels.markPrinted(storeId, 'ozon', ['70679248-0294-7']);
  assert.equal(printedLabels.isPrinted(storeId, 'ozon', '70679248-0294-7'), true);
  assert.equal(printedLabels.isPrinted(storeId, 'wb', '5414910358'), false);
});

test('filterUnprinted excludes marked ids', () => {
  printedLabels.markPrinted(storeId, 'wb', ['100', '200']);
  assert.deepEqual(printedLabels.filterUnprinted(storeId, 'wb', ['100', '200', '300']), ['300']);
});

test('pruneMarketplace drops ids not in current eligible list', () => {
  printedLabels.markPrinted(storeId, 'ozon', ['A', 'B', 'C']);
  printedLabels.pruneMarketplace(storeId, 'ozon', ['B', 'D']);
  assert.equal(printedLabels.isPrinted(storeId, 'ozon', 'A'), false);
  assert.equal(printedLabels.isPrinted(storeId, 'ozon', 'B'), true);
  assert.equal(printedLabels.isPrinted(storeId, 'ozon', 'C'), false);
});

test('pruneExpiredEntries removes stale ids by TTL', () => {
  const staleAt = new Date(Date.now() - 46 * 24 * 60 * 60 * 1000).toISOString();
  fs.writeFileSync(
    printedLabelsPath(),
    JSON.stringify({ ozon: { OLD: staleAt }, wb: {}, ym: {} }, null, 2),
    'utf-8',
  );
  printedLabels.pruneMarketplace(storeId, 'ozon', []);
  assert.equal(printedLabels.isPrinted(storeId, 'ozon', 'OLD'), false);
  const store = JSON.parse(fs.readFileSync(printedLabelsPath(), 'utf-8')) as {
    ozon: Record<string, string>;
  };
  assert.equal(Object.keys(store.ozon).length, 0);
});

test('markPrinted deduplicates ids in one call', () => {
  printedLabels.markPrinted(storeId, 'ozon', ['Z', 'Z', 'Z']);
  const store = JSON.parse(fs.readFileSync(printedLabelsPath(), 'utf-8')) as {
    ozon: Record<string, string>;
  };
  assert.equal(Object.keys(store.ozon).filter((id) => id === 'Z').length, 1);
});

test('markPrinted supports ym bucket', () => {
  printedLabels.markPrinted(storeId, 'ym', ['62803804160']);
  assert.equal(printedLabels.isPrinted(storeId, 'ym', '62803804160'), true);
  assert.deepEqual(
    printedLabels.filterUnprinted(storeId, 'ym', ['62803804160', '62801614403']),
    ['62801614403'],
  );
});
