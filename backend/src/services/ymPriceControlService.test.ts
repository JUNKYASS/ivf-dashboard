import assert from 'node:assert/strict';
import test from 'node:test';
import { assemblePriceControl } from './priceControlService';
import {
  mergeYmPublishedOfferIds,
  ymOffersToPriceItems,
  type YmPricedOffer,
} from './ymPriceControlService';

test('объединение PUBLISHED offerId дедуплицирует и режет пробелы', () => {
  const merged = mergeYmPublishedOfferIds([' A ', 'B', 'A', '  ', 'C']);
  assert.deepEqual([...merged].sort(), ['A', 'B', 'C']);
});

test('ваша цена 12952 при минимуме 7950 завышена, пустой минимум — нет ограничения', () => {
  const prices = new Map<string, YmPricedOffer>([
    ['GT-220110-PP-33-PositiveDeepGrey2', {
      offerId: 'GT-220110-PP-33-PositiveDeepGrey2',
      price: 12952,
      minPrice: 7950,
    }],
    ['IN-CORRIDOR', { offerId: 'IN-CORRIDOR', price: 1000, minPrice: 1000 }],
    ['NO-MIN', { offerId: 'NO-MIN', price: 4000, minPrice: 0 }],
  ]);
  const result = assemblePriceControl(
    'ivf',
    ymOffersToPriceItems(
      ['GT-220110-PP-33-PositiveDeepGrey2', 'IN-CORRIDOR', 'NO-MIN', 'MISSING'],
      prices,
    ),
    '2026-12-12T00:00:00.000Z',
    'ym',
  );

  assert.equal(result.marketplace, 'ym');
  assert.equal(result.totalInSale, 4);
  const sample = result.rows.find((row) => row.offerId === 'GT-220110-PP-33-PositiveDeepGrey2');
  assert.equal(sample?.status, 'high');
  assert.equal(sample?.price, 12952);
  assert.equal(sample?.minPrice, 7950);
  assert.equal(result.rows.some((row) => row.offerId === 'IN-CORRIDOR'), false);
  assert.equal(result.rows.find((row) => row.offerId === 'NO-MIN')?.status, 'no_limit');
  assert.equal(result.rows.find((row) => row.offerId === 'MISSING')?.status, 'no_limit');
});
