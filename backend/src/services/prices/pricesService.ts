import { parseStoreId, type StoreId } from '../../stores/registry';
import { getStoreDefinition } from '../../stores/registry';
import {
  aggregateOzonAccruals,
  applyFamilyAverages,
  emptyFamilyStats,
  feeSpreadsOf,
  median,
} from './ozonAccrualAggregate';
import {
  cardPriceMedian,
  eachIsoDay,
  fetchOzonAccrualsForRange,
  fetchOzonMarketSnapshot,
} from './ozonUnitEconomicsAnalyzeService';
import { displayFamilyKey, parseFamilyKey } from './pricesFamily';
import {
  getTaxProfile,
  insertFamily,
  listFamilies,
  patchFamilyInputs,
  saveFamilyAnalysis,
  updateTaxProfile,
  type FamilyAnalysis,
  type PricesFamilyRow,
  type PricesMarketplace,
  PricesStorageError,
} from './pricesRepository';
import {
  calculateUnitEconomics,
  type FamilyInputs,
  type TaxProfile,
  type UnitEconomicsResult,
} from './unitEconomics';

export type PricesFamilyView = PricesFamilyRow & {
  displayName: string;
  result: UnitEconomicsResult;
};

export type PricesSnapshot = {
  storeId: StoreId;
  marketplace: PricesMarketplace;
  tax: TaxProfile;
  families: PricesFamilyView[];
  lastAnalysis: { from: string; to: string; sales: number; analyzedAt: string } | null;
};

const ALLOWED_MARKETPLACES = new Set<PricesMarketplace>(['ozon', 'wb', 'ym']);
const analyzeLocks = new Set<string>();

const FAMILY_PATCH_KEYS: Array<keyof FamilyInputs> = [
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

export function parsePricesMarketplace(value: string): PricesMarketplace {
  if (ALLOWED_MARKETPLACES.has(value as PricesMarketplace)) return value as PricesMarketplace;
  throw new PricesStorageError('Неизвестный маркетплейс');
}

export function assertTkOzonSlice(storeId: StoreId, marketplace: PricesMarketplace): void {
  if (storeId !== 'tk' || marketplace !== 'ozon') {
    throw new PricesStorageError('В этой версии доступен только кабинет ТК и Ozon');
  }
}

export function parseStoreParam(value: string): StoreId {
  const storeId = parseStoreId(value);
  if (!storeId) throw new PricesStorageError('Неизвестный кабинет');
  return storeId;
}

function lockKey(storeId: StoreId, marketplace: PricesMarketplace): string {
  return `${storeId}:${marketplace}`;
}

function toView(
  storeId: StoreId,
  row: PricesFamilyRow,
  tax: TaxProfile,
): PricesFamilyView {
  const prefix = getStoreDefinition(storeId).marketplaceArticlePrefix;
  return {
    ...row,
    displayName: displayFamilyKey(row.familyKey, prefix),
    result: calculateUnitEconomics(row.inputs, tax),
  };
}

function lastAnalysisOf(families: PricesFamilyRow[]): PricesSnapshot['lastAnalysis'] {
  let latest: FamilyAnalysis | null = null;
  for (const family of families) {
    if (!family.analysis) continue;
    if (!latest || family.analysis.analyzedAt > latest.analyzedAt) latest = family.analysis;
  }
  if (!latest) return null;
  const sales = families.reduce((sum, family) => {
    if (!family.analysis) return sum;
    if (family.analysis.from !== latest.from || family.analysis.to !== latest.to) return sum;
    return sum + family.analysis.sales;
  }, 0);
  return { from: latest.from, to: latest.to, sales, analyzedAt: latest.analyzedAt };
}

export async function getPricesSnapshot(
  storeId: StoreId,
  marketplace: PricesMarketplace,
): Promise<PricesSnapshot> {
  assertTkOzonSlice(storeId, marketplace);
  const tax = await getTaxProfile(storeId, marketplace);
  const families = await listFamilies(storeId, marketplace);
  return {
    storeId,
    marketplace,
    tax,
    families: families.map((row) => toView(storeId, row, tax)),
    lastAnalysis: lastAnalysisOf(families),
  };
}

function parseNullableNumber(value: unknown, field: string): number | null {
  if (value === null) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(',', '.'));
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new PricesStorageError(`Некорректное поле ${field}`);
}

export function parseFamilyPatch(body: unknown): Partial<FamilyInputs> {
  if (!body || typeof body !== 'object') throw new PricesStorageError('Пустое тело запроса');
  const source = body as Record<string, unknown>;
  const patch: Partial<FamilyInputs> = {};
  for (const key of FAMILY_PATCH_KEYS) {
    if (key in source) patch[key] = parseNullableNumber(source[key], key);
  }
  if (Object.keys(patch).length === 0) throw new PricesStorageError('Нет полей для сохранения');
  return patch;
}

export function parseTaxPatch(body: unknown): Partial<TaxProfile> {
  if (!body || typeof body !== 'object') throw new PricesStorageError('Пустое тело запроса');
  const source = body as Record<string, unknown>;
  for (const key of ['usnRate', 'vatRate', 'minTaxRate'] as const) {
    if (key in source) {
      throw new PricesStorageError('Ставки УСН, НДС и минималки задаются кабинетом и не меняются со страницы');
    }
  }
  const patch: Partial<TaxProfile> = {};
  if ('targetMargin' in source) {
    const value = parseNullableNumber(source.targetMargin, 'targetMargin');
    if (value == null) throw new PricesStorageError('Некорректное поле targetMargin');
    patch.targetMargin = value;
  }
  if (Object.keys(patch).length === 0) throw new PricesStorageError('Нет полей для сохранения');
  return patch;
}

export async function patchPricesFamily(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  familyKeyRaw: string,
  body: unknown,
): Promise<PricesSnapshot> {
  assertTkOzonSlice(storeId, marketplace);
  const familyKey = parseFamilyKey(familyKeyRaw);
  if (!familyKey) throw new PricesStorageError('Некорректный ключ группы артикулов');
  await patchFamilyInputs(storeId, marketplace, familyKey, parseFamilyPatch(body));
  return getPricesSnapshot(storeId, marketplace);
}

export async function patchPricesTax(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  body: unknown,
): Promise<PricesSnapshot> {
  assertTkOzonSlice(storeId, marketplace);
  await updateTaxProfile(storeId, marketplace, parseTaxPatch(body));
  return getPricesSnapshot(storeId, marketplace);
}

export async function addPricesFamily(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  body: unknown,
): Promise<PricesSnapshot> {
  assertTkOzonSlice(storeId, marketplace);
  const raw = body && typeof body === 'object' ? (body as { familyKey?: unknown }).familyKey : null;
  const familyKey = parseFamilyKey(typeof raw === 'string' ? raw : '');
  if (!familyKey) throw new PricesStorageError('Укажите группу артикулов GT, TT или LT');
  await insertFamily(storeId, marketplace, familyKey);
  return getPricesSnapshot(storeId, marketplace);
}

export function parseAnalyzeBody(body: unknown): { from: string; to: string; familyKey: string | null } {
  if (!body || typeof body !== 'object') throw new PricesStorageError('Укажите период from/to');
  const source = body as { from?: unknown; to?: unknown; familyKey?: unknown };
  const from = typeof source.from === 'string' ? source.from.trim() : '';
  const to = typeof source.to === 'string' ? source.to.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    throw new PricesStorageError('Период должен быть в формате YYYY-MM-DD');
  }
  try {
    eachIsoDay(from, to);
  } catch (error) {
    throw new PricesStorageError(error instanceof Error ? error.message : 'Некорректный период');
  }
  if (source.familyKey == null || source.familyKey === '') {
    return { from, to, familyKey: null };
  }
  if (typeof source.familyKey !== 'string') {
    throw new PricesStorageError('Некорректный ключ группы артикулов');
  }
  const familyKey = parseFamilyKey(source.familyKey);
  if (!familyKey) throw new PricesStorageError('Некорректный ключ группы артикулов');
  return { from, to, familyKey };
}

export async function analyzePrices(
  storeId: StoreId,
  marketplace: PricesMarketplace,
  body: unknown,
): Promise<PricesSnapshot> {
  assertTkOzonSlice(storeId, marketplace);
  const { from, to, familyKey } = parseAnalyzeBody(body);
  const key = lockKey(storeId, marketplace);
  if (analyzeLocks.has(key)) {
    throw new PricesStorageError('Анализ уже выполняется', 409);
  }
  analyzeLocks.add(key);
  try {
    const snapshot = await fetchOzonMarketSnapshot(storeId);
    const accruals = await fetchOzonAccrualsForRange(storeId, from, to);
    const { families: statsByFamily } = aggregateOzonAccruals(accruals, snapshot.skuToOffer);
    const rows = await listFamilies(storeId, marketplace);
    const targets = familyKey ? rows.filter((row) => row.familyKey === familyKey) : rows;
    if (familyKey && targets.length === 0) {
      throw new PricesStorageError('Такой группы артикулов нет', 404);
    }
    const analyzedAt = new Date().toISOString();

    for (const row of targets) {
      const stats = statsByFamily.get(row.familyKey) ?? emptyFamilyStats();
      const prices = snapshot.cardPrices.get(row.familyKey) ?? [];
      const inputs = applyFamilyAverages(row.inputs, stats, prices);
      const analysis: FamilyAnalysis = {
        from,
        to,
        sales: stats.sales,
        returns: stats.returns,
        seller: stats.seller,
        avgSellerPrice: stats.sales > 0 ? stats.seller / stats.sales : null,
        cardPriceMedian: cardPriceMedian(snapshot.cardPrices, row.familyKey) ?? median(prices),
        spreads: feeSpreadsOf(stats),
        analyzedAt,
      };
      await saveFamilyAnalysis(storeId, marketplace, row.familyKey, inputs, analysis);
    }

    return getPricesSnapshot(storeId, marketplace);
  } finally {
    analyzeLocks.delete(key);
  }
}
