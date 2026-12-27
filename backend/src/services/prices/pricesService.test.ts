import assert from 'node:assert/strict';
import test from 'node:test';
import { eachIsoDay } from './ozonUnitEconomicsAnalyzeService';
import { parseAnalyzeBody, parseFamilyPatch, parseTaxPatch } from './pricesService';
import { PricesStorageError } from './pricesRepository';

test('период анализа включает обе даты', () => {
  assert.deepEqual(eachIsoDay('2026-11-01', '2026-11-03'), [
    '2026-11-01',
    '2026-11-02',
    '2026-11-03',
  ]);
});

test('patch семьи принимает жёлтые поля', () => {
  assert.deepEqual(parseFamilyPatch({ price: 13000, cost: null }), { price: 13000, cost: null });
  assert.deepEqual(parseFamilyPatch({ laborCost: 150 }), { laborCost: 150 });
});

test('patch налога отклоняет пустое тело', () => {
  assert.throws(() => parseTaxPatch({}), PricesStorageError);
});

test('patch налога не даёт менять ставки кабинета', () => {
  assert.throws(() => parseTaxPatch({ usnRate: 0.05 }), PricesStorageError);
  assert.deepEqual(parseTaxPatch({ targetMargin: 0.07 }), { targetMargin: 0.07 });
});

test('анализ одной группы нормализует ключ', () => {
  assert.deepEqual(parseAnalyzeBody({ from: '2026-11-01', to: '2026-11-30', familyKey: '2GT-220120-BZ-33' }), {
    from: '2026-11-01',
    to: '2026-11-30',
    familyKey: 'GT-220120-BZ-33',
  });
});
