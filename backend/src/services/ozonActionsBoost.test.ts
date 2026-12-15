import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyOzonPrice } from './priceControlService';
import {
  boostSignal,
  mergeBoostIntoRows,
  parseBoostMoney,
  toElasticEntries,
  type BoostRow,
  type ElasticBoostEntry,
} from './ozonActionsBoost';

function entry(patch: Partial<ElasticBoostEntry> & Pick<ElasticBoostEntry, 'productId' | 'currentBoost'>): ElasticBoostEntry {
  return {
    actionId: 1,
    actionTitle: 'Эластичный бустинг',
    minBoost: 15,
    maxBoost: 55,
    priceMinElastic: 1200,
    priceMaxElastic: 1000,
    quarantined: false,
    ...patch,
  };
}

function highRow(productId: number, offerId: string): BoostRow {
  return {
    offerId,
    productId,
    sku: null,
    name: null,
    price: 5100,
    minPrice: 4630,
    deviationRub: 470,
    deviationPercent: 10.2,
    status: 'high',
  };
}

test('деньги акции читаются числом и объектом amount', () => {
  assert.equal(parseBoostMoney(3560), 3560);
  assert.equal(parseBoostMoney({ amount: '3560', currency: 'RUB' }), 3560);
  assert.equal(parseBoostMoney({ amount: '1 000' }), null);
  assert.equal(parseBoostMoney(null), null);
});

test('сток и промокод без лестницы отбрасываются', () => {
  const entries = toElasticEntries(7, 'Скидка на сток', [
    { id: 1, current_boost: 0, min_boost: 0, max_boost: 0 },
    { id: 2, current_boost: 12, min_boost: 1, max_boost: 12, price_min_elastic: { amount: '900', currency: 'RUB' } },
  ]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0]?.productId, 2);
  assert.equal(entries[0]?.priceMinElastic, 900);
  assert.equal(entries[0]?.actionTitle, 'Скидка на сток');
});

test('буст берётся из «Эластичный бустинг», нулевая акция его не затирает', () => {
  const rows = mergeBoostIntoRows(
    [{ offerId: 'LT-240105-MCFS-8-1x1lavanda', productId: 10, price: 1815, minPrice: 1000 }],
    [highRow(10, 'LT-240105-MCFS-8-1x1lavanda')],
    [
      entry({
        productId: 10,
        actionId: 2,
        actionTitle: '12.12 — только один день!',
        currentBoost: 0,
        minBoost: 0,
        maxBoost: 0,
        priceMinElastic: 100,
        priceMaxElastic: 100,
      }),
      entry({
        productId: 10,
        actionId: 1,
        actionTitle: 'Эластичный бустинг. Без ограничения срока действия',
        currentBoost: 52.2,
        minBoost: 15,
        maxBoost: 55,
      }),
    ],
    classifyOzonPrice,
    [
      { productId: 10, actionId: 2, actionTitle: '12.12 — только один день!' },
      { productId: 10, actionId: 1, actionTitle: 'Эластичный бустинг. Без ограничения срока действия' },
      { productId: 10, actionId: 3, actionTitle: 'Новогодний супербустинг' },
    ],
  );
  assert.equal(rows[0]?.boost?.currentBoost, 52.2);
  assert.equal(rows[0]?.boost?.actionId, 1);
  assert.deepEqual(
    rows[0]?.actions?.map((action) => action.actionTitle),
    [
      '12.12 — только один день!',
      'Новогодний супербустинг',
      'Эластичный бустинг. Без ограничения срока действия',
    ],
  );
});

test('карантин без просевшей цены минимального буста не даёт сигнал', () => {
  const quarantined = entry({ productId: 1, currentBoost: 15, quarantined: true, priceMinElastic: 1200 });
  assert.equal(boostSignal(quarantined, 990), null);
});

test('уже собранная строка коридора с сигналом поднять становится raise', () => {
  const okRow: BoostRow = {
    offerId: 'in',
    productId: 1,
    sku: null,
    name: null,
    price: 1000,
    minPrice: 1000,
    deviationRub: 0,
    deviationPercent: 0,
    status: 'ok',
  };
  const rows = mergeBoostIntoRows(
    [{ offerId: 'in', productId: 1, price: 1000, minPrice: 1000 }],
    [okRow],
    [entry({ productId: 1, currentBoost: 40, priceMinElastic: 900 })],
    classifyOzonPrice,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.status, 'raise');
  assert.equal(rows[0]?.boost?.signal, 'raise');
});

test('цена минимального буста ниже ограничения — поднять, в том числе товар из коридора', () => {
  const rows = mergeBoostIntoRows(
    [
      { offerId: 'in', productId: 1, price: 1000, minPrice: 1000 },
      { offerId: 'above-limit', productId: 2, price: 1100, minPrice: 1000 },
    ],
    [highRow(2, 'above-limit')],
    [
      entry({ productId: 1, currentBoost: 40, priceMinElastic: 900 }),
      entry({ productId: 2, currentBoost: 40, priceMinElastic: 900 }),
    ],
    classifyOzonPrice,
  );
  const inCorridor = rows.find((row) => row.offerId === 'in');
  const above = rows.find((row) => row.offerId === 'above-limit');
  assert.equal(inCorridor?.status, 'raise');
  assert.equal(inCorridor?.boost?.signal, 'raise');
  assert.equal(above?.status, 'high');
  assert.equal(above?.boost?.signal, 'raise');
});

test('цена минимального буста не ниже ограничения — не поднять', () => {
  const same = entry({ productId: 1, currentBoost: 20, priceMinElastic: 1000 });
  const higher = entry({ productId: 1, currentBoost: 20, priceMinElastic: 1100 });
  assert.equal(boostSignal(same, 1000), null);
  assert.equal(boostSignal(higher, 1000), null);
});

test('буст на верхней отметке при цене минимального буста не ниже ограничения — держать', () => {
  const rows = mergeBoostIntoRows(
    [{ offerId: 'high', productId: 3, price: 5100, minPrice: 4630 }],
    [highRow(3, 'high')],
    [entry({ productId: 3, currentBoost: 55, priceMinElastic: 5000, priceMaxElastic: 4000 })],
    classifyOzonPrice,
  );
  assert.equal(rows[0]?.status, 'high');
  assert.equal(rows[0]?.boost?.signal, 'hold');
});

test('участник без товара в ценах не создаёт строку', () => {
  const rows = mergeBoostIntoRows(
    [],
    [],
    [entry({ productId: 99, currentBoost: 15 })],
    classifyOzonPrice,
  );
  assert.equal(rows.length, 0);
});

test('копейка ниже ограничения уже попадает в поднять', () => {
  const dipped = entry({ productId: 1, currentBoost: 52.2, priceMinElastic: 999.99 });
  assert.equal(boostSignal(dipped, 1000), 'raise');
});

test('кандидат вне акции: цена не выше цены минимального буста — подходит', () => {
  const rows = mergeBoostIntoRows(
    [
      { offerId: 'fits', productId: 1, price: 1000, minPrice: 900 },
      { offerId: 'above', productId: 2, price: 1300, minPrice: 900 },
      { offerId: 'inside', productId: 3, price: 800, minPrice: 700 },
    ],
    [highRow(1, 'fits'), highRow(2, 'above'), highRow(3, 'inside')],
    [entry({ productId: 3, actionId: 1, currentBoost: 40, priceMinElastic: 900 })],
    classifyOzonPrice,
    [],
    [
      entry({ productId: 1, actionId: 1, currentBoost: 0, priceMinElastic: 1000 }),
      entry({ productId: 2, actionId: 1, currentBoost: 0, priceMinElastic: 1000 }),
      entry({ productId: 3, actionId: 1, currentBoost: 0, priceMinElastic: 500 }),
    ],
  );
  assert.equal(rows.find((row) => row.offerId === 'fits')?.elasticFit?.fitsMinBoost, true);
  assert.equal(rows.find((row) => row.offerId === 'above')?.elasticFit?.fitsMinBoost, false);
  assert.equal(rows.find((row) => row.offerId === 'inside')?.elasticFit, undefined);
  assert.equal(rows.find((row) => row.offerId === 'inside')?.boost?.currentBoost, 40);
});
