import { ensureSchema, getPool, isDatabaseConfigured } from '../../db/pool';
import type { StoreId } from '../../stores/registry';
import {
  TK_GT_COSTS,
  TK_OZON_SEED_FAMILIES,
  TK_OZON_TAX_SEED,
} from './pricesFamily';
import {
  EMPTY_FAMILY_INPUTS,
  mergeFamilyInputs,
  type FamilyInputs,
  type TaxProfile,
} from './unitEconomics';

export type PricesMarketplace = 'ozon' | 'wb' | 'ym';

export type ValueSpread = {
  min: number;
  max: number;
  avg: number;
  median: number;
};

export type FeeSpreads = {
  commissionRate: ValueSpread | null;
  acquiringRate: ValueSpread | null;
  dropoff: ValueSpread | null;
  logistics: ValueSpread | null;
  lastMile: ValueSpread | null;
  reverse: ValueSpread | null;
  penalty: ValueSpread | null;
};

export type FamilyAnalysis = {
  from: string;
  to: string;
  sales: number;
  returns: number;
  seller: number;
  avgSellerPrice: number | null;
  cardPriceMedian: number | null;
  /** Сумма обратной логистики за период, ₽ (модуль). */
  reverseTotal: number;
  /** Сумма штрафов за период, ₽ (модуль). */
  penaltyTotal: number;
  spreads: FeeSpreads | null;
  analyzedAt: string;
};

export type FamilyInputLocks = Partial<Record<keyof FamilyInputs, boolean>>;

export type PricesFamilyRow = {
  familyKey: string;
  inputs: FamilyInputs;
  inputLocks: FamilyInputLocks;
  analysis: FamilyAnalysis | null;
  updatedAt: string;
};

export class PricesStorageError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'PricesStorageError';
    this.status = status;
  }
}

const INPUT_KEYS: Array<keyof FamilyInputs> = [
  'price',
  'cost',
  'commissionRate',
  'acquiringRate',
  'dropoff',
  'logistics',
  'lastMile',
  'reverse',
  'penalty',
  'laborCost',
];

function requireDatabase(): void {
  if (!isDatabaseConfigured()) {
    throw new PricesStorageError('База данных не настроена (DATABASE_URL)', 503);
  }
}

async function ready(): Promise<void> {
  requireDatabase();
  await ensureSchema();
}

function asNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeFamilyInputs(raw: unknown): FamilyInputs {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const inputs = { ...EMPTY_FAMILY_INPUTS };
  for (const key of INPUT_KEYS) {
    if (key in source) inputs[key] = asNumber(source[key]);
  }
  if (inputs.commissionRate == null) inputs.commissionRate = EMPTY_FAMILY_INPUTS.commissionRate;
  return inputs;
}

export function normalizeFamilyInputLocks(raw: unknown): FamilyInputLocks {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const locksRaw = source.inputLocks;
  if (!locksRaw || typeof locksRaw !== 'object') return {};
  const locks = locksRaw as Record<string, unknown>;
  const inputLocks: FamilyInputLocks = {};
  for (const key of INPUT_KEYS) {
    if (locks[key] === true) inputLocks[key] = true;
  }
  return inputLocks;
}

export function familyInputsJson(inputs: FamilyInputs, inputLocks: FamilyInputLocks): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...inputs };
  if (Object.keys(inputLocks).length > 0) payload.inputLocks = inputLocks;
  return payload;
}

function mergeInputLocks(current: FamilyInputLocks, patch: FamilyInputLocks | undefined): FamilyInputLocks {
  if (!patch) return current;
  const next = { ...current };
  for (const key of INPUT_KEYS) {
    if (!(key in patch)) continue;
    if (patch[key] === true) next[key] = true;
    else delete next[key];
  }
  return next;
}

function seedInputs(familyKey: string): FamilyInputs {
  return {
    ...EMPTY_FAMILY_INPUTS,
    cost: TK_GT_COSTS[familyKey] ?? null,
  };
}

export async function ensurePricesSeed(storeId: StoreId, marketplace: PricesMarketplace): Promise<void> {
  await ready();
  if (storeId !== 'tk' || marketplace !== 'ozon') return;

  const pool = getPool();
  await pool.query(
    `INSERT INTO prices_tax_profile (store_id, marketplace, usn_rate, vat_rate, min_tax_rate, target_margin)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (store_id, marketplace) DO NOTHING`,
    [
      storeId,
      marketplace,
      TK_OZON_TAX_SEED.usnRate,
      TK_OZON_TAX_SEED.vatRate,
      TK_OZON_TAX_SEED.minTaxRate,
      TK_OZON_TAX_SEED.targetMargin,
    ],
  );

  for (const familyKey of TK_OZON_SEED_FAMILIES) {
    await pool.query(
      `INSERT INTO prices_family (store_id, marketplace, family_key, inputs)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (store_id, marketplace, family_key) DO NOTHING`,
      [storeId, marketplace, familyKey, JSON.stringify(seedInputs(familyKey))],
    );
  }
}

export async function getTaxProfile(
  storeId: StoreId,
  marketplace: PricesMarketplace,
): Promise<TaxProfile> {
  await ensurePricesSeed(storeId, marketplace);
  const { rows } = await getPool().query<{
    usn_rate: string;
    vat_rate: string;
    min_tax_rate: string;
    target_margin: string;
  }>(
    `SELECT usn_rate, vat_rate, min_tax_rate, target_margin
     FROM prices_tax_profile
     WHERE store_id = $1 AND marketplace = $2`,
    [storeId, marketplace],
  );
  const row = rows[0];
  if (!row) {
    throw new PricesStorageError('Профиль налога не найден', 404);
  }
  return {
    usnRate: Number(row.usn_rate),
    vatRate: Number(row.vat_rate),
    minTaxRate: Number(row.min_tax_rate),
    targetMargin: Number(row.target_margin),
  };
}

export async function updateTaxProfile(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  patch: Partial<TaxProfile>,
): Promise<TaxProfile> {
  const current = await getTaxProfile(storeId, marketplace);
  const next: TaxProfile = {
    usnRate: patch.usnRate ?? current.usnRate,
    vatRate: patch.vatRate ?? current.vatRate,
    minTaxRate: patch.minTaxRate ?? current.minTaxRate,
    targetMargin: patch.targetMargin ?? current.targetMargin,
  };
  for (const [label, value] of Object.entries(next)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new PricesStorageError(`Некорректная ставка: ${label}`);
    }
  }
  await getPool().query(
    `UPDATE prices_tax_profile
     SET usn_rate = $3, vat_rate = $4, min_tax_rate = $5, target_margin = $6
     WHERE store_id = $1 AND marketplace = $2`,
    [storeId, marketplace, next.usnRate, next.vatRate, next.minTaxRate, next.targetMargin],
  );
  return next;
}

export async function listFamilies(
  storeId: StoreId,
  marketplace: PricesMarketplace,
): Promise<PricesFamilyRow[]> {
  await ensurePricesSeed(storeId, marketplace);
  const { rows } = await getPool().query<{
    family_key: string;
    inputs: unknown;
    analysis: FamilyAnalysis | null;
    updated_at: Date;
  }>(
    `SELECT family_key, inputs, analysis, updated_at
     FROM prices_family
     WHERE store_id = $1 AND marketplace = $2
     ORDER BY family_key`,
    [storeId, marketplace],
  );
  return rows.map((row) => ({
    familyKey: row.family_key,
    inputs: normalizeFamilyInputs(row.inputs),
    inputLocks: normalizeFamilyInputLocks(row.inputs),
    analysis: row.analysis,
    updatedAt: row.updated_at.toISOString(),
  }));
}

export async function getFamily(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  familyKey: string,
): Promise<PricesFamilyRow> {
  await ensurePricesSeed(storeId, marketplace);
  const { rows } = await getPool().query<{
    family_key: string;
    inputs: unknown;
    analysis: FamilyAnalysis | null;
    updated_at: Date;
  }>(
    `SELECT family_key, inputs, analysis, updated_at
     FROM prices_family
     WHERE store_id = $1 AND marketplace = $2 AND family_key = $3`,
    [storeId, marketplace, familyKey],
  );
  const row = rows[0];
  if (!row) throw new PricesStorageError('Семейство не найдено', 404);
  return {
    familyKey: row.family_key,
    inputs: normalizeFamilyInputs(row.inputs),
    inputLocks: normalizeFamilyInputLocks(row.inputs),
    analysis: row.analysis,
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function patchFamilyInputs(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  familyKey: string,
  patch: Partial<FamilyInputs>,
  inputLocksPatch?: FamilyInputLocks,
): Promise<PricesFamilyRow> {
  const current = await getFamily(storeId, marketplace, familyKey);
  const inputs = mergeFamilyInputs(current.inputs, patch);
  const inputLocks = mergeInputLocks(current.inputLocks, inputLocksPatch);
  await getPool().query(
    `UPDATE prices_family
     SET inputs = $4::jsonb, updated_at = now()
     WHERE store_id = $1 AND marketplace = $2 AND family_key = $3`,
    [storeId, marketplace, familyKey, JSON.stringify(familyInputsJson(inputs, inputLocks))],
  );
  return getFamily(storeId, marketplace, familyKey);
}

export async function insertFamily(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  familyKey: string,
): Promise<PricesFamilyRow> {
  await ensurePricesSeed(storeId, marketplace);
  try {
    await getPool().query(
      `INSERT INTO prices_family (store_id, marketplace, family_key, inputs)
       VALUES ($1, $2, $3, $4::jsonb)`,
      [storeId, marketplace, familyKey, JSON.stringify(seedInputs(familyKey))],
    );
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === '23505') throw new PricesStorageError('Такая группа артикулов уже есть');
    throw error;
  }
  return getFamily(storeId, marketplace, familyKey);
}

export async function saveFamilyAnalysis(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  familyKey: string,
  inputs: FamilyInputs,
  inputLocks: FamilyInputLocks,
  analysis: FamilyAnalysis,
): Promise<void> {
  await getPool().query(
    `UPDATE prices_family
     SET inputs = $4::jsonb, analysis = $5::jsonb, updated_at = now()
     WHERE store_id = $1 AND marketplace = $2 AND family_key = $3`,
    [
      storeId,
      marketplace,
      familyKey,
      JSON.stringify(familyInputsJson(inputs, inputLocks)),
      JSON.stringify(analysis),
    ],
  );
}
