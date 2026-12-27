import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  aggregateOzonAccruals,
  applyFamilyAverages,
  feeSpreadsOf,
  saleCommissionAmount,
  type OzonAccrual,
} from './ozonAccrualAggregate';
import { EMPTY_FAMILY_INPUTS } from './unitEconomics';

type Fixture = {
  skuToOffer: Record<string, string>;
  accruals: OzonAccrual[];
};

function loadFixture(): { accruals: OzonAccrual[]; skuToOffer: Map<number, string> } {
  const file = path.join(__dirname, 'fixtures', 'accrual-2026-12-15-sample.json');
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Fixture;
  const skuToOffer = new Map<number, string>(
    Object.entries(raw.skuToOffer).map(([sku, offer]) => [Number(sku), offer]),
  );
  return { accruals: raw.accruals, skuToOffer };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

test('фикстура 15.12: средние на продажу, комиссия из отчёта', () => {
  const { accruals, skuToOffer } = loadFixture();
  const { families } = aggregateOzonAccruals(accruals, skuToOffer);
  const gt = families.get('GT-150120-BZ-50');
  const tt = families.get('TT-220120-M-BZ-6');
  assert.ok(gt);
  assert.ok(tt);
  assert.equal(gt.sales, 3);
  assert.equal(tt.sales, 1);
  assert.equal(round2(gt.seller), 10120 + 10120 + 11300);
  assert.equal(round2(Math.abs(gt.dropoff) / gt.sales), 10);
  assert.ok(Math.abs(gt.acquiring) > 0);
  assert.ok(Math.abs(gt.penalty) > 0);

  const next = applyFamilyAverages(
    { ...EMPTY_FAMILY_INPUTS, cost: 4000, commissionRate: 0.5 },
    gt,
    [12200, 12200, 12400],
  );
  assert.equal(next.price, 12200);
  assert.ok((next.commissionRate ?? 0) > 0.4);
  assert.ok((next.commissionRate ?? 1) < 0.6);
  assert.equal(round2((next.commissionRate ?? 0) * 100), round2((gt.commission / gt.seller) * 100));
  assert.equal(next.cost, 4000);
  assert.equal(round2(next.dropoff ?? NaN), 10);
  assert.ok((next.acquiringRate ?? 0) > 0);
  assert.ok((next.acquiringRate ?? 1) < 0.05);

  const spreads = feeSpreadsOf(gt);
  assert.ok(spreads?.logistics);
  assert.ok((spreads?.logistics?.min ?? 0) <= (spreads?.logistics?.max ?? 0));
  assert.equal(round2(spreads?.dropoff?.avg ?? NaN), 10);
  assert.equal(spreads?.commissionRate?.avg, gt.commission / gt.seller);
});

test('декабрьская комиссия = скидка Ozon + residual', () => {
  assert.equal(
    saleCommissionAmount({
      seller_price: { amount: '11300' },
      sale_amount: { amount: '6371.08' },
      sale_commission: null,
      commission: { amount: '-721.08' },
    }, 11300),
    5650,
  );
});

test('возврат и reverse не увеличивают продажи, sales=0 не затирает inputs', () => {
  const skuToOffer = new Map<number, string>([[6134014040, '2GT-150120-BZ-50-StarNightBlack']]);
  const sale: OzonAccrual = {
    unit_number: 'sale-1',
    accrued_category: 'POSTING',
    posting: {
      products: [{
        sku: 6134014040,
        quantity: 1,
        commission: {
          seller_price: { amount: '10000' },
          sale_commission: { amount: '-4800' },
          commission: { amount: '-4800' },
          sale_amount: { amount: '10000' },
        },
        delivery: {
          total_accrued: { amount: '-100' },
          services: [
            { type_id: 32, accrued: { amount: '-80' } },
            { type_id: 16, accrued: { amount: '-10' } },
            { type_id: 29, accrued: { amount: '-10' } },
          ],
        },
      }],
    },
  };
  const ret: OzonAccrual = {
    unit_number: 'ret-1',
    accrued_category: 'POSTING',
    posting: {
      products: [{
        sku: 6134014040,
        quantity: 1,
        commission: { seller_price: { amount: '-10000' } },
        delivery: {
          total_accrued: { amount: '-50' },
          services: [
            { type_id: 59, accrued: { amount: '-40' } },
            { type_id: 45, accrued: { amount: '-10' } },
          ],
        },
      }],
    },
  };
  const cabinetFine: OzonAccrual = {
    unit_number: 'orphan-1',
    accrued_category: 'NON_ITEM',
    non_item_fee: { type_id: 139, accrued: { amount: '-30' } },
  };

  const { families, cabinetPenalty } = aggregateOzonAccruals([sale, ret, cabinetFine], skuToOffer);
  const gt = families.get('GT-150120-BZ-50');
  assert.ok(gt);
  assert.equal(gt.sales, 1);
  assert.equal(gt.returns, 1);
  assert.equal(gt.commission, 4800);
  const averaged = applyFamilyAverages({ ...EMPTY_FAMILY_INPUTS, cost: 4000 }, gt, [10000]);
  assert.equal(averaged.commissionRate, 0.48);
  assert.equal(round2(Math.abs(gt.reverse)), 50);
  assert.equal(gt.penalty, 0);
  assert.equal(cabinetPenalty, -30);

  const kept = applyFamilyAverages(
    { ...EMPTY_FAMILY_INPUTS, price: 11111, logistics: 400, cost: 4000 },
    { ...gt, sales: 0 },
    [13000],
  );
  assert.equal(kept.price, 11111);
  assert.equal(kept.logistics, 400);
  assert.equal(kept.laborCost, null);
});
