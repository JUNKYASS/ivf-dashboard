import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import { assemblePriceControl } from './priceControlService';
import { parseWbPriceCell, parseWbPriceSheet, wbSheetToPriceItems } from './wbPriceControlService';

function workbookBuffer(rows: unknown[][]): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Минимальная цена для автоакций');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

const HEADERS = [
  'Артикул WB',
  'Артикул продавца',
  'Цена со скидкой',
  'Текущая минимальная цена для применения скидки по автоакции',
  'Новая минимальная цена для применения скидки по автоакции, RUB',
];

test('из ячейки берётся цена до скобок', () => {
  assert.equal(parseWbPriceCell('1800 (осталось 16 дней)'), 1800);
  assert.equal(parseWbPriceCell('1 130 (осталось 2 дня)'), 1130);
  assert.equal(parseWbPriceCell(11864), 11864);
  assert.equal(parseWbPriceCell('0'), 0);
  assert.equal(parseWbPriceCell(''), null);
});

test('excel читает цену со скидкой и текущий минимум, повтор артикула игнорируется', () => {
  const buffer = workbookBuffer([
    HEADERS,
    [399954483, 'GT-220120-BZ-33-Florans', 11864, '7865 (осталось 16 дней)', ''],
    [1, 'GT-220120-BZ-33-Florans', 1, '1 (осталось 1 день)', ''],
    [2, 'SHF-WB-180200', 2000, '0', '9000'],
    ['', '', 100, '100', ''],
  ]);

  const rows = parseWbPriceSheet(buffer);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    offerId: 'GT-220120-BZ-33-Florans',
    nmId: 399954483,
    price: 11864,
    minPrice: 7865,
  });
  assert.equal(rows[1]?.price, 2000);
  assert.equal(rows[1]?.minPrice, 0);
});

test('файл без цены со скидкой отклоняется', () => {
  const buffer = workbookBuffer([
    ['Артикул продавца', 'Текущая минимальная цена для применения скидки по автоакции'],
    ['A', '100 (осталось 2 дня)'],
  ]);
  assert.throws(() => parseWbPriceSheet(buffer), /Цена со скидкой/);
});

test('сборка WB считает коридор только по колонкам файла', () => {
  const rows = parseWbPriceSheet(workbookBuffer([
    HEADERS,
    [399954483, 'GT-1', 11864, '7865 (осталось 16 дней)', ''],
    [2, 'GT-2', 2000, 0, ''],
    [3, 'GT-3', 1000, 1000, ''],
  ]));
  const result = assemblePriceControl('ivf', wbSheetToPriceItems(rows), '2026-12-11T00:00:00.000Z', 'wb');
  assert.equal(result.marketplace, 'wb');
  assert.equal(result.totalInSale, 3);
  assert.equal(result.rows.find((row) => row.offerId === 'GT-1')?.status, 'high');
  assert.equal(result.rows.find((row) => row.offerId === 'GT-1')?.price, 11864);
  assert.equal(result.rows.find((row) => row.offerId === 'GT-2')?.status, 'no_limit');
  assert.equal(result.rows.find((row) => row.offerId === 'GT-2')?.minPrice, null);
  assert.equal(result.rows.some((row) => row.offerId === 'GT-3'), false);
});
