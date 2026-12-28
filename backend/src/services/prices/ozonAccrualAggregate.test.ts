import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  aggregateOzonAccruals,
  analyzedInputFieldValue,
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
  assert.equal(next.dropoff, 10);
  const customDropoff = applyFamilyAverages(
    { ...EMPTY_FAMILY_INPUTS, cost: 4000, dropoff: 12 },
    { ...gt, dropoff: -21, sales: 3 },
    [12200, 12200, 12400],
  );
  assert.equal(customDropoff.dropoff, 12);
  assert.ok((next.acquiringRate ?? 0) > 0);
  assert.ok((next.acquiringRate ?? 1) < 0.05);

  const spreads = feeSpreadsOf(gt);
  assert.ok(spreads?.logistics);
  assert.ok((spreads?.logistics?.min ?? 0) <= (spreads?.logistics?.max ?? 0));
  assert.equal(round2(spreads?.dropoff?.avg ?? NaN), 10);
  assert.equal(spreads?.commissionRate?.avg, gt.commission / gt.seller);
  assertSpreadInside(spreads);
});

function assertSpreadInside(spreads: ReturnType<typeof feeSpreadsOf>): void {
  if (!spreads) return;
  for (const spread of Object.values(spreads)) {
    if (!spread) continue;
    assert.ok(spread.min <= spread.avg && spread.avg <= spread.max);
    assert.ok(spread.min <= spread.median && spread.median <= spread.max);
  }
}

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

test('qty>1: комиссия и sale_amount уже на отправление, ставка 23%', () => {
  const skuToOffer = new Map<number, string>([[6517734173, '2LT-240105-MCFS-1-3x3lightblue']]);
  const sale: OzonAccrual = {
    unit_number: '62009655-0260-1',
    accrued_category: 'POSTING',
    posting: {
      products: [{
        sku: 6517734173,
        quantity: 5,
        commission: {
          seller_price: { amount: '300' },
          sale_amount: { amount: '1427.2' },
          sale_commission: null,
          commission: { amount: '-272.2' },
        },
      }],
    },
  };

  assert.equal(
    round2(saleCommissionAmount(sale.posting?.products?.[0]?.commission, 1500)),
    345,
  );

  const { families } = aggregateOzonAccruals([sale], skuToOffer);
  const lt = families.get('LT-240105-MCFS-1');
  assert.ok(lt);
  assert.equal(lt.sales, 5);
  assert.equal(round2(lt.seller), 1500);
  assert.equal(round2(lt.commission), 345);
  const averaged = applyFamilyAverages({ ...EMPTY_FAMILY_INPUTS, cost: 100 }, lt, [300]);
  assert.equal(round2((averaged.commissionRate ?? 0) * 100), 23);
  const spreads = feeSpreadsOf(lt);
  assert.equal(round2((spreads?.commissionRate?.avg ?? 0) * 100), 23);
  assert.equal(round2((spreads?.commissionRate?.min ?? 0) * 100), 23);
  assert.equal(round2((spreads?.commissionRate?.max ?? 0) * 100), 23);
  assertSpreadInside(spreads);
});

test('qty>1: логистика и миля отправления делятся на количество штук', () => {
  const skuToOffer = new Map<number, string>([
    [6517734173, '2LT-240105-MCFS-1-3x3lightblue'],
    [6517734130, '2LT-240105-MCFS-1-1x1yellow'],
  ]);
  const posting = (
    unit: string,
    sku: number,
    qty: number,
    logistics: string,
    lastMile: string,
    lastMileType: number,
  ): OzonAccrual => ({
    unit_number: unit,
    accrued_category: 'POSTING',
    posting: {
      products: [{
        sku,
        quantity: qty,
        commission: {
          seller_price: { amount: '300' },
          sale_amount: { amount: String(285 * qty) },
          sale_commission: null,
          commission: { amount: String(-50 * qty) },
        },
        delivery: {
          services: [
            { type_id: 32, accrued: { amount: logistics } },
            { type_id: lastMileType, accrued: { amount: lastMile } },
          ],
        },
      }],
    },
  });

  const { families } = aggregateOzonAccruals([
    posting('62009655-0260-1', 6517734173, 5, '-290', '-19.95', 29),
    posting('32768198-0135-1', 6517734130, 3, '-132', '-75', 98),
  ], skuToOffer);
  const lt = families.get('LT-240105-MCFS-1');
  assert.ok(lt);
  assert.equal(lt.sales, 8);
  assert.equal(round2(Math.abs(lt.logistics)), 422);
  const averaged = applyFamilyAverages({ ...EMPTY_FAMILY_INPUTS, cost: 100 }, lt, [300]);
  assert.equal(round2(averaged.logistics ?? NaN), 51);
  assert.equal(round2(averaged.lastMile ?? NaN), 14.5);
  const spreads = feeSpreadsOf(lt);
  assert.equal(round2(spreads?.logistics?.min ?? NaN), 44);
  assert.equal(round2(spreads?.logistics?.max ?? NaN), 58);
  assert.equal(round2(spreads?.logistics?.avg ?? NaN), 51);
  assert.equal(round2(spreads?.lastMile?.avg ?? NaN), 14.5);
  assertSpreadInside(spreads);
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

  assert.equal(
    analyzedInputFieldValue('commissionRate', { ...EMPTY_FAMILY_INPUTS, cost: 4000 }, gt, [10000]),
    0.48,
  );
  assert.equal(
    analyzedInputFieldValue('commissionRate', { ...EMPTY_FAMILY_INPUTS, cost: 4000 }, { ...gt, sales: 0 }, [10000]),
    undefined,
  );

  const lockedCommission = applyFamilyAverages(
    { ...EMPTY_FAMILY_INPUTS, commissionRate: 0.23, cost: 4000 },
    gt,
    [10000],
    { commissionRate: true },
  );
  assert.equal(lockedCommission.commissionRate, 0.23);
  assert.equal(lockedCommission.logistics, averaged.logistics);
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

  const spreads = feeSpreadsOf(gt);
  assert.equal(spreads?.reverse?.min, 50);
  assert.equal(spreads?.reverse?.max, 50);
  assert.equal(spreads?.reverse?.avg, 50);
  assertSpreadInside(spreads);
});

test('разброс reverse/penalty/эквайринга не смешивает события со средней на продажу', () => {
  const skuToOffer = new Map<number, string>([[6134014040, '2LT-220105-MCFS-8']]);
  const sale = (unit: string, seller: string): OzonAccrual => ({
    unit_number: unit,
    accrued_category: 'POSTING',
    posting: {
      products: [{
        sku: 6134014040,
        quantity: 1,
        commission: {
          seller_price: { amount: seller },
          sale_commission: { amount: '-1000' },
          commission: { amount: '-1000' },
          sale_amount: { amount: seller },
        },
        delivery: {
          total_accrued: { amount: '-180' },
          services: [{ type_id: 32, accrued: { amount: '-180' } }],
        },
      }],
    },
  });
  const returnRow = (typeId: number, amount: string): OzonAccrual => ({
    unit_number: 'return-1',
    accrued_category: 'POSTING',
    posting: {
      products: [{
        sku: 6134014040,
        quantity: 1,
        commission: { seller_price: { amount: '0' } },
        delivery: {
          total_accrued: { amount },
          services: [{ type_id: typeId, accrued: { amount } }],
        },
      }],
    },
  });
  const acquiring = (unit: string, amount: string): OzonAccrual => ({
    unit_number: unit,
    accrued_category: 'ITEM',
    item_fees: { fees: [{ sku: 6134014040, fees: [{ type_id: 1, accrued: { amount } }] }] },
  });
  const fine: OzonAccrual = {
    unit_number: 'sale-1',
    accrued_category: 'NON_ITEM',
    non_item_fee: { type_id: 139, accrued: { amount: '-27.5' } },
  };

  const { families } = aggregateOzonAccruals([
    sale('sale-1', '2750'),
    sale('sale-2', '2750'),
    returnRow(32, '-105'),
    returnRow(59, '-105'),
    returnRow(16, '-10'),
    returnRow(29, '-10.25'),
    returnRow(45, '-15'),
    acquiring('sale-1', '-29.68'),
    acquiring('sale-2', '-36.18'),
    acquiring('refund-1', '-54.19'),
    acquiring('refund-1', '54.19'),
    fine,
  ], skuToOffer);

  const lt = families.get('LT-220105-MCFS-8');
  assert.ok(lt);
  assert.equal(lt.sales, 2);
  assert.equal(round2(Math.abs(lt.logistics)), 465);
  assert.equal(round2(Math.abs(lt.lastMile)), 10.25);
  assert.equal(round2(Math.abs(lt.reverse)), 120);
  assert.equal(round2(Math.abs(lt.reverse) / lt.sales), 60);
  const spreads = feeSpreadsOf(lt);
  assert.equal(round2(spreads?.reverse?.max ?? NaN), 120);
  assert.equal(round2(spreads?.reverse?.avg ?? NaN), 120);
  assert.equal(spreads?.penalty?.avg, 27.5);
  assert.equal(lt.samples.acquiring.length, 2);
  assert.equal(lt.samples.logistics.length, 3);
  assertSpreadInside(spreads);
});

test('невыкуп кладёт логистику и милю в свои поля, reverse складывает три возвратные услуги', () => {
  const skuToOffer = new Map<number, string>([[6134014040, '2GT-220120-BZ-33']]);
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
          total_accrued: { amount: '-404' },
          services: [
            { type_id: 32, accrued: { amount: '-384' } },
            { type_id: 16, accrued: { amount: '-10' } },
            { type_id: 29, accrued: { amount: '-10' } },
          ],
        },
      }],
    },
  };
  const unredeemed: OzonAccrual[] = [
    {
      unit_number: 'refuse-1',
      accrued_category: 'POSTING',
      posting: {
        products: [{
          sku: 6134014040,
          quantity: 1,
          delivery: {
            total_accrued: { amount: '-183' },
            services: [{ type_id: 32, accrued: { amount: '-183' } }],
          },
        }],
      },
    },
    {
      unit_number: 'refuse-1',
      accrued_category: 'POSTING',
      posting: {
        products: [{
          sku: 6134014040,
          quantity: 1,
          delivery: {
            total_accrued: { amount: '-8' },
            services: [{ type_id: 29, accrued: { amount: '-8' } }],
          },
        }],
      },
    },
    {
      unit_number: 'refuse-1',
      accrued_category: 'POSTING',
      posting: {
        products: [{
          sku: 6134014040,
          quantity: 1,
          delivery: {
            total_accrued: { amount: '-10' },
            services: [{ type_id: 16, accrued: { amount: '-10' } }],
          },
        }],
      },
    },
    {
      unit_number: 'refuse-1',
      accrued_category: 'POSTING',
      posting: {
        products: [{
          sku: 6134014040,
          quantity: 1,
          delivery: {
            total_accrued: { amount: '-339' },
            services: [{ type_id: 59, accrued: { amount: '-339' } }],
          },
        }],
      },
    },
    {
      unit_number: 'refuse-1',
      accrued_category: 'POSTING',
      posting: {
        products: [{
          sku: 6134014040,
          quantity: 1,
          delivery: {
            total_accrued: { amount: '-15' },
            services: [{ type_id: 45, accrued: { amount: '-15' } }],
          },
        }],
      },
    },
    {
      unit_number: 'refuse-1',
      accrued_category: 'POSTING',
      posting: {
        products: [{
          sku: 6134014040,
          quantity: 1,
          delivery: {
            total_accrued: { amount: '-9.04' },
            services: [{ type_id: 143, accrued: { amount: '-9.04' } }],
          },
        }],
      },
    },
  ];

  const { families } = aggregateOzonAccruals([sale, ...unredeemed], skuToOffer);
  const gt = families.get('GT-220120-BZ-33');
  assert.ok(gt);
  assert.equal(gt.sales, 1);
  assert.equal(round2(Math.abs(gt.logistics)), 567);
  assert.equal(round2(Math.abs(gt.lastMile)), 18);
  assert.equal(round2(Math.abs(gt.dropoff)), 20);
  assert.equal(round2(Math.abs(gt.reverse)), 363.04);
  const averaged = applyFamilyAverages({ ...EMPTY_FAMILY_INPUTS, cost: 4257 }, gt, [13190]);
  assert.equal(averaged.dropoff, 10);
  assert.equal(round2(averaged.logistics ?? NaN), 283.5);
  assert.equal(round2(averaged.lastMile ?? NaN), 9);
  assert.equal(round2(averaged.reverse ?? NaN), 363.04);
  assert.equal(gt.samples.logistics.length, 2);
  assert.equal(gt.samples.lastMile.length, 2);
  const spreads = feeSpreadsOf(gt);
  assert.equal(round2(spreads?.reverse?.avg ?? NaN), 363.04);
  assert.equal(gt.samples.reverse.length, 1);
  assertSpreadInside(spreads);
});
