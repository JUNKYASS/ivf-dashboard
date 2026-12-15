import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendPublishedInSaleOkRows,
  assemblePriceControl,
  classifyOzonPrice,
  comparePriceControlRows,
  markInSale,
  type PriceControlRow,
} from './priceControlService';

test('равные цена и ограничение остаются в коридоре', () => {
  assert.equal(classifyOzonPrice(1000, 1000), 'ok');
});

test('верхняя граница в копейках включительно', () => {
  assert.equal(classifyOzonPrice(1070, 1000), 'ok');
  assert.equal(classifyOzonPrice(1070.01, 1000), 'high');
  assert.equal(classifyOzonPrice(4954.1, 4630), 'ok');
  assert.equal(classifyOzonPrice(4954.11, 4630), 'high');
});

test('копейка ниже ограничения — занижена', () => {
  assert.equal(classifyOzonPrice(999.99, 1000), 'low');
});

test('эталон 5100 / 4630 завышен', () => {
  assert.equal(classifyOzonPrice(5100, 4630), 'high');
});

test('пустая или нулевая цена и ограничение — нет ограничения', () => {
  assert.equal(classifyOzonPrice(1000, 0), 'no_limit');
  assert.equal(classifyOzonPrice(0, 1000), 'no_limit');
  assert.equal(classifyOzonPrice(-1, 100), 'no_limit');
  assert.equal(classifyOzonPrice(100, -5), 'no_limit');
});

test('сборка Ozon оставляет коридор и считает группы нарушений', () => {
  const result = assemblePriceControl(
    'ivf',
    [
      { offer_id: 'ok', product_id: 1, price: { price: 1000, min_price: 1000 } },
      { offer_id: 'high-small', product_id: 2, price: { price: 1100, min_price: 1000 } },
      { offer_id: 'high-big', product_id: 3, price: { price: 5100, min_price: 4630 } },
      { offer_id: 'low', product_id: 4, price: { price: 900, min_price: 1000 } },
      { offer_id: 'empty', product_id: 5, price: { price: 500, min_price: 0 } },
      { offer_id: '  ', product_id: 6, price: { price: 1, min_price: 1 } },
    ],
    '2026-12-10T00:00:00.000Z',
  );

  assert.equal(result.totalInSale, 5);
  assert.deepEqual(result.counts, { low: 1, high: 2, noLimit: 1, raise: 0 });
  assert.deepEqual(
    result.rows.map((row) => row.offerId),
    ['low', 'high-big', 'high-small', 'empty', 'ok'],
  );
  const inCorridor = result.rows.find((row) => row.offerId === 'ok');
  assert.equal(inCorridor?.status, 'ok');
  assert.equal(inCorridor?.name, null);
  assert.equal(inCorridor?.sku, null);
  const reference = result.rows.find((row) => row.offerId === 'high-big');
  assert.equal(reference?.deviationRub, 470);
  assert.equal(reference?.deviationPercent, 10.2);
  assert.equal(result.rows.find((row) => row.offerId === 'empty')?.minPrice, null);
});

test('внутри группы без ограничения сортировка по артикулу', () => {
  const rows: PriceControlRow[] = [
    {
      offerId: 'Я',
      productId: 1,
      sku: null,
      name: null,
      price: 10,
      minPrice: null,
      deviationRub: null,
      deviationPercent: null,
      status: 'no_limit',
    },
    {
      offerId: 'А',
      productId: 2,
      sku: null,
      name: null,
      price: 10,
      minPrice: null,
      deviationRub: null,
      deviationPercent: null,
      status: 'no_limit',
    },
  ];
  rows.sort(comparePriceControlRows);
  assert.deepEqual(
    rows.map((row) => row.offerId),
    ['А', 'Я'],
  );
});

test('в продажу PUBLISHED добавляет ok-строки, которых не было в отклонениях', () => {
  const rows = [
    {
      offerId: 'HIGH',
      productId: 0,
      sku: null,
      name: null,
      price: 2000,
      minPrice: 1000,
      deviationRub: 1000,
      deviationPercent: 100,
      status: 'high' as const,
    },
  ];
  const published = new Set(['HIGH', 'OK-1']);
  const items = [
    { offer_id: 'HIGH', price: { price: 2000, min_price: 1000 } },
    { offer_id: 'OK-1', price: { price: 1000, min_price: 1000 } },
  ];
  const merged = appendPublishedInSaleOkRows(rows, items, published);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((row) => row.offerId === 'OK-1')?.status, 'ok');
});

test('отметка в продаже срезает пробелы и чужой артикул не берёт', () => {
  const rows = [
    { offerId: 'A', inSale: false },
    { offerId: ' B ', inSale: false },
    { offerId: 'C', inSale: true },
  ];
  markInSale(rows, ['A', '  B', '']);
  assert.equal(rows[0].inSale, true);
  assert.equal(rows[1].inSale, true);
  assert.equal(rows[2].inSale, false);
});
