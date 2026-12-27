import assert from 'node:assert/strict';
import test from 'node:test';
import { formatRuDate, maskRuDate, parseRuDate } from './ruDate';

test('ISO дата показывается как день.месяц.год', () => {
  assert.equal(formatRuDate('2026-11-01'), '01.11.2026');
  assert.equal(formatRuDate('2026-11-30'), '30.11.2026');
});

test('русская дата парсится обратно в ISO', () => {
  assert.equal(parseRuDate('01.11.2026'), '2026-11-01');
  assert.equal(parseRuDate('1.11.2026'), '2026-11-01');
  assert.equal(parseRuDate('31.02.2026'), null);
  assert.equal(parseRuDate('2026-11-01'), null);
});

test('маска сама ставит точки', () => {
  assert.equal(maskRuDate('01112026'), '01.11.2026');
  assert.equal(maskRuDate('01.11.2026 extra'), '01.11.2026');
});
