import test from 'node:test';
import assert from 'node:assert/strict';
import {
  marketplaceArticleForStore,
  withStoreMarketplaceArticlesOnStockRows,
} from './sharedMapping';

test('ТК добавляет префикс 2 к артикулу из IVF mapping', () => {
  assert.equal(marketplaceArticleForStore('DC-1', 'tk'), '2DC-1');
  assert.equal(marketplaceArticleForStore('2DC-1', 'tk'), '2DC-1');
  assert.equal(marketplaceArticleForStore('DC-1', 'ivf'), 'DC-1');
});

test('withStoreMarketplaceArticlesOnStockRows меняет только колонку артикула', () => {
  const rows = withStoreMarketplaceArticlesOnStockRows([['GT-1', 'barcode', 5]], 'tk');
  assert.deepEqual(rows, [['2GT-1', 'barcode', 5]]);
});