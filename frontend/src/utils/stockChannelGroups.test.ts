import assert from 'node:assert/strict';
import test from 'node:test';
import type { StockSyncChannelMeta } from '../types';
import { groupStockChannelsByStore, marketplaceShortLabel } from './stockChannelGroups';

function channel(
  storeId: StockSyncChannelMeta['storeId'],
  marketplace: StockSyncChannelMeta['marketplace'],
): StockSyncChannelMeta {
  return {
    id: `${storeId}:${marketplace}`,
    label: `${storeId} ${marketplace}`,
    storeId,
    marketplace,
    configured: true,
    warehouseId: '1',
    warehouseName: 'Склад',
    stale: false,
  };
}

test('витрины собираются в колонки IVF и ТК', () => {
  const groups = groupStockChannelsByStore([
    channel('ivf', 'ozon'),
    channel('ivf', 'wb'),
    channel('ivf', 'ym'),
    channel('tk', 'ozon'),
    channel('tk', 'wb'),
    channel('tk', 'ym'),
  ]);

  assert.deepEqual(
    groups.map((group) => group.label),
    ['IVF', 'ТК'],
  );
  assert.deepEqual(
    groups.map((group) => group.channels.map((item) => marketplaceShortLabel(item.marketplace))),
    [
      ['Ozon', 'WB', 'ЯМ'],
      ['Ozon', 'WB', 'ЯМ'],
    ],
  );
});

test('пустой кабинет в таблицу не попадает', () => {
  const groups = groupStockChannelsByStore([channel('ivf', 'ozon')]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0]?.storeId, 'ivf');
});
