import assert from 'node:assert/strict';
import test from 'node:test';
import { loadEnvFile } from '../../loadEnv';
import { isDatabaseConfigured } from '../../db/pool';
import { TK_OZON_SEED_FAMILIES } from './pricesFamily';
import {
  ensurePricesSeed,
  getTaxProfile,
  listFamilies,
  normalizeFamilyInputs,
  normalizeFamilyInputLocks,
} from './pricesRepository';

loadEnvFile();

test('normalizeFamilyInputs читает jsonb и ставит комиссию 50%', () => {
  const inputs = normalizeFamilyInputs({ cost: 4257, logistics: '480' });
  assert.equal(inputs.cost, 4257);
  assert.equal(inputs.logistics, 480);
  assert.equal(inputs.commissionRate, 0.5);
  assert.equal(inputs.price, null);
});

test('normalizeFamilyInputLocks читает inputLocks из jsonb', () => {
  assert.deepEqual(
    normalizeFamilyInputLocks({ price: 100, inputLocks: { commissionRate: true, logistics: false, cost: true } }),
    { commissionRate: true, cost: true },
  );
});

test('сид TK Ozon создаёт профиль 15/22 и 18 семейств', async (t) => {
  if (!isDatabaseConfigured()) {
    t.skip('DATABASE_URL не задан');
    return;
  }
  await ensurePricesSeed('tk', 'ozon');
  const tax = await getTaxProfile('tk', 'ozon');
  assert.equal(tax.usnRate, 0.15);
  assert.equal(tax.vatRate, 0.22);
  assert.equal(tax.minTaxRate, 0.01);
  const families = await listFamilies('tk', 'ozon');
  const keys = new Set(families.map((row) => row.familyKey));
  for (const key of TK_OZON_SEED_FAMILIES) {
    assert.equal(keys.has(key), true);
  }
  const gt = families.find((row) => row.familyKey === 'GT-220120-BZ-33');
  assert.equal(gt?.inputs.cost, 4257);
  const tt = families.find((row) => row.familyKey === 'TT-220120-M-BZ-4');
  assert.equal(tt?.inputs.cost, null);
});
