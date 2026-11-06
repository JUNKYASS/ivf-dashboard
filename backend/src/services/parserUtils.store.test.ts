import assert from 'node:assert/strict';
import test from 'node:test';
import { toOzonRows } from './parserUtils';
import { getStoreDefinition } from '../stores/registry';

test('toOzonRows uses store-specific Ozon warehouse id', () => {
  const rows = toOzonRows([['2GT-1', '123', 5]], getStoreDefinition('tk').ozonStockWarehouseId);
  assert.equal(
    rows[0]?.['Название склада (идентификатор склада)'],
    'Станкостроителей 1 (1020005036317290)',
  );

  const ivfRows = toOzonRows([['GT-1', '123', 5]], getStoreDefinition('ivf').ozonStockWarehouseId);
  assert.equal(
    ivfRows[0]?.['Название склада (идентификатор склада)'],
    'СЦ (Коляново) (1020002072018000)',
  );
});
