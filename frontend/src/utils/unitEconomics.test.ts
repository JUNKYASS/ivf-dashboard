import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateUnitEconomics, type FamilyInputs, type TaxProfile } from './unitEconomics';

const TK_TAX: TaxProfile = {
  usnRate: 0.15,
  vatRate: 0.22,
  minTaxRate: 0.01,
  targetMargin: 0.07,
};

const ETALON: FamilyInputs = {
  price: 13000,
  cost: 4257,
  commissionRate: 0.5,
  acquiringRate: 157.9 / 12200,
  dropoff: 9.36,
  logistics: 480,
  lastMile: 9.12,
  reverse: 95.84,
  penalty: 122,
  laborCost: null,
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

test('клиентский калькулятор совпадает с Excel 946.44', () => {
  const result = calculateUnitEconomics(ETALON, TK_TAX);
  assert.equal(round2(result.net ?? NaN), 946.44);
  assert.equal(round2((result.margin ?? NaN) * 100), 7.28);
  assert.equal(result.regime, 'УСН 15%');
});

test('пустая обработка считается как 10 ₽', () => {
  const withNull = calculateUnitEconomics({ ...ETALON, dropoff: null }, TK_TAX);
  const withTen = calculateUnitEconomics({ ...ETALON, dropoff: 10 }, TK_TAX);
  assert.equal(withNull.net, withTen.net);
});

test('стоимость работы уменьшает чистую и не трогает УСН', () => {
  const base = calculateUnitEconomics(ETALON, TK_TAX);
  const withLabor = calculateUnitEconomics({ ...ETALON, laborCost: 200 }, TK_TAX);
  assert.equal(round2(withLabor.net ?? NaN), round2((base.net ?? 0) - 200));
  assert.equal(withLabor.usnPaid, base.usnPaid);
});
