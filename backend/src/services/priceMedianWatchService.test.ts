import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertMedianWatchMarketplace,
  MEDIAN_WATCH_STORE_IDS,
  MedianWatchStorageError,
} from './priceMedianWatchService';

test('assertMedianWatchMarketplace accepts ozon, wb and ym', () => {
  assert.equal(assertMedianWatchMarketplace('ozon'), 'ozon');
  assert.equal(assertMedianWatchMarketplace('wb'), 'wb');
  assert.equal(assertMedianWatchMarketplace('ym'), 'ym');
});

test('assertMedianWatchMarketplace rejects unknown marketplace', () => {
  assert.throws(() => assertMedianWatchMarketplace('amazon'), MedianWatchStorageError);
});

test('median watch storage is per cabinet (ivf and tk)', () => {
  assert.deepEqual(MEDIAN_WATCH_STORE_IDS, ['ivf', 'tk']);
});