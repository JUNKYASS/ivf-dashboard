import { parseFamilyKey } from './pricesFamily';
import {
  DEFAULT_COMMISSION_RATE,
  DEFAULT_DROPOFF,
  type FamilyInputs,
} from './unitEconomics';

export type MoneyAmount = { amount?: string | number | null } | null | undefined;

export type AccrualService = {
  type_id?: number;
  accrued?: MoneyAmount;
};

export type AccrualProduct = {
  sku?: number;
  quantity?: number;
  delivery?: {
    total_accrued?: MoneyAmount;
    services?: AccrualService[];
  } | null;
  commission?: {
    seller_price?: MoneyAmount;
    sale_amount?: MoneyAmount;
    sale_commission?: MoneyAmount;
    commission?: MoneyAmount;
  } | null;
};

export type OzonAccrual = {
  unit_number?: string | null;
  accrued_category?: string | null;
  posting?: { products?: AccrualProduct[] } | null;
  item_fees?: {
    fees?: Array<{
      sku?: number;
      fees?: Array<{ type_id?: number; accrued?: MoneyAmount }>;
    }>;
  } | null;
  non_item_fee?: { type_id?: number; accrued?: MoneyAmount } | null;
};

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

export type FamilyAccrualStats = {
  sales: number;
  returns: number;
  seller: number;
  acquiring: number;
  dropoff: number;
  logistics: number;
  lastMile: number;
  reverse: number;
  penalty: number;
  commission: number;
  samples: {
    commissionRate: number[];
    acquiring: number[];
    dropoff: number[];
    logistics: number[];
    lastMile: number[];
    reverse: number[];
    penalty: number[];
  };
};

const DROPOFF_TYPES = new Set([16, 17]);
const LOGISTICS_TYPES = new Set([32, 142, 144]);
const LAST_MILE_TYPES = new Set([29, 98]);
const REVERSE_TYPES = new Set([45, 59, 143, 145]);
const PENALTY_TYPES = new Set([93, 94, 139]);

export function moneyAmount(value: MoneyAmount): number {
  if (value == null) return 0;
  const raw = value.amount;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Number(raw.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function emptyFamilyStats(): FamilyAccrualStats {
  return {
    sales: 0,
    returns: 0,
    seller: 0,
    acquiring: 0,
    dropoff: 0,
    logistics: 0,
    lastMile: 0,
    reverse: 0,
    penalty: 0,
    commission: 0,
    samples: {
      commissionRate: [],
      acquiring: [],
      dropoff: [],
      logistics: [],
      lastMile: [],
      reverse: [],
      penalty: [],
    },
  };
}

function emptyStats(): FamilyAccrualStats {
  return emptyFamilyStats();
}

function pushSaleCommissionSample(
  stats: FamilyAccrualStats,
  qty: number,
  lineSeller: number,
  commission: number,
): void {
  const units = Math.max(1, Math.round(qty));
  const rate = lineSeller > 0 ? commission / lineSeller : 0;
  for (let i = 0; i < units; i += 1) {
    stats.samples.commissionRate.push(rate);
  }
}

export function spreadOf(values: number[], avgOverride?: number | null): ValueSpread | null {
  const clean = values.filter((value) => Number.isFinite(value));
  if (clean.length === 0) return null;
  const sampleAvg = clean.reduce((sum, value) => sum + value, 0) / clean.length;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const avg = avgOverride != null && Number.isFinite(avgOverride) && avgOverride >= min && avgOverride <= max
    ? avgOverride
    : sampleAvg;
  const mid = median(clean);
  if (mid == null) return null;
  return { min, max, avg, median: mid };
}

export function feeSpreadsOf(stats: FamilyAccrualStats): FeeSpreads | null {
  if (stats.sales <= 0) return null;
  const avgSeller = stats.seller / stats.sales;
  const acquiringRates = avgSeller > 0
    ? stats.samples.acquiring.map((amount) => Math.abs(amount) / avgSeller)
    : [];
  return {
    commissionRate: spreadOf(
      stats.samples.commissionRate,
      stats.seller > 0 ? stats.commission / stats.seller : null,
    ),
    acquiringRate: spreadOf(
      acquiringRates,
      stats.seller > 0 ? Math.abs(stats.acquiring) / stats.seller : null,
    ),
    dropoff: spreadOf(stats.samples.dropoff),
    logistics: spreadOf(stats.samples.logistics),
    lastMile: spreadOf(stats.samples.lastMile),
    reverse: spreadOf(stats.samples.reverse),
    penalty: spreadOf(stats.samples.penalty),
  };
}

export function saleCommissionAmount(
  commission: AccrualProduct['commission'],
  sellerAmount: number,
): number {
  if (!commission || !(sellerAmount > 0)) return 0;
  if (commission.sale_commission != null) {
    return Math.abs(moneyAmount(commission.sale_commission));
  }
  const field = Math.abs(moneyAmount(commission.commission));
  const saleAmount = commission.sale_amount != null ? moneyAmount(commission.sale_amount) : null;
  if (saleAmount != null && saleAmount + 0.009 < sellerAmount) {
    return sellerAmount - saleAmount + field;
  }
  return field;
}

function familyOfSku(sku: number | undefined, skuToOffer: Map<number, string>): string | null {
  if (sku == null) return null;
  return parseFamilyKey(skuToOffer.get(Number(sku)));
}

function addService(stats: FamilyAccrualStats, typeId: number | undefined, amount: number): void {
  if (typeId != null && DROPOFF_TYPES.has(typeId)) stats.dropoff += amount;
  else if (typeId != null && LOGISTICS_TYPES.has(typeId)) stats.logistics += amount;
  else if (typeId != null && LAST_MILE_TYPES.has(typeId)) stats.lastMile += amount;
  else if (typeId != null && REVERSE_TYPES.has(typeId)) stats.reverse += amount;
}

function feeBucket(
  typeId: number | undefined,
): 'dropoff' | 'logistics' | 'lastMile' | 'reverse' | null {
  if (typeId != null && DROPOFF_TYPES.has(typeId)) return 'dropoff';
  if (typeId != null && LOGISTICS_TYPES.has(typeId)) return 'logistics';
  if (typeId != null && LAST_MILE_TYPES.has(typeId)) return 'lastMile';
  if (typeId != null && REVERSE_TYPES.has(typeId)) return 'reverse';
  return null;
}

function addUnitAmount(
  units: Map<string, number>,
  unitNumber: string | null | undefined,
  amount: number,
  fallbackKey: string,
): void {
  const key = unitNumber && unitNumber.trim() ? unitNumber : fallbackKey;
  units.set(key, (units.get(key) ?? 0) + amount);
}

function unitSamples(units: Map<string, number> | undefined): number[] {
  if (!units) return [];
  return [...units.values()].map((amount) => Math.abs(amount)).filter((amount) => amount > 0);
}

function unitQtyKey(
  unitNumber: string | null | undefined,
  fallbackKey: string,
): string {
  return unitNumber && unitNumber.trim() ? unitNumber : fallbackKey;
}

function rememberUnitQty(
  qtyByUnit: Map<string, number>,
  seenQty: Set<string>,
  unitNumber: string | null | undefined,
  sku: number | undefined,
  qty: number,
  fallbackKey: string,
): void {
  const unitKey = unitQtyKey(unitNumber, fallbackKey);
  const seenKey = `${unitKey}|${sku ?? ''}`;
  if (seenQty.has(seenKey)) return;
  seenQty.add(seenKey);
  qtyByUnit.set(unitKey, (qtyByUnit.get(unitKey) ?? 0) + Math.max(1, qty));
}

function unitSamplesPerItem(
  units: Map<string, number> | undefined,
  qtyByUnit: Map<string, number> | undefined,
): number[] {
  if (!units) return [];
  const samples: number[] = [];
  for (const [key, amount] of units) {
    const abs = Math.abs(amount);
    if (!(abs > 0)) continue;
    const qty = Math.max(1, qtyByUnit?.get(key) ?? 1);
    samples.push(abs / qty);
  }
  return samples;
}

export function median(values: number[]): number | null {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function aggregateOzonAccruals(
  accruals: OzonAccrual[],
  skuToOffer: Map<number, string>,
): { families: Map<string, FamilyAccrualStats>; cabinetPenalty: number } {
  const families = new Map<string, FamilyAccrualStats>();
  const unitToFamily = new Map<string, string>();
  const reverseUnits = new Map<string, Map<string, number>>();
  const logisticsUnits = new Map<string, Map<string, number>>();
  const lastMileUnits = new Map<string, Map<string, number>>();
  const logisticsQty = new Map<string, Map<string, number>>();
  const lastMileQty = new Map<string, Map<string, number>>();
  const seenLogisticsQty = new Set<string>();
  const seenLastMileQty = new Set<string>();
  const dropoffUnits = new Map<string, Map<string, number>>();
  const acquiringUnits = new Map<string, Map<string, number>>();
  let reverseFallback = 0;
  let logisticsFallback = 0;
  let lastMileFallback = 0;
  let dropoffFallback = 0;
  let acquiringFallback = 0;
  let cabinetPenalty = 0;

  const familyUnits = (
    store: Map<string, Map<string, number>>,
    familyKey: string,
  ): Map<string, number> => {
    const current = store.get(familyKey) ?? new Map<string, number>();
    store.set(familyKey, current);
    return current;
  };

  const bucket = (familyKey: string): FamilyAccrualStats => {
    const current = families.get(familyKey) ?? emptyStats();
    families.set(familyKey, current);
    return current;
  };

  for (const accrual of accruals) {
    if (accrual.accrued_category !== 'POSTING') continue;
    for (const product of accrual.posting?.products ?? []) {
      const familyKey = familyOfSku(product.sku, skuToOffer);
      if (!familyKey) continue;
      const stats = bucket(familyKey);
      const qty = Number(product.quantity || 1) || 1;
      const sellerPrice = moneyAmount(product.commission?.seller_price);
      const hasSeller = product.commission?.seller_price != null;
      const services = product.delivery?.services ?? [];

      if (accrual.unit_number) unitToFamily.set(accrual.unit_number, familyKey);
      rememberUnitQty(
        familyUnits(logisticsQty, familyKey),
        seenLogisticsQty,
        accrual.unit_number,
        product.sku,
        qty,
        `logistics-qty-${familyKey}-${product.sku ?? 'sku'}`,
      );
      rememberUnitQty(
        familyUnits(lastMileQty, familyKey),
        seenLastMileQty,
        accrual.unit_number,
        product.sku,
        qty,
        `last-mile-qty-${familyKey}-${product.sku ?? 'sku'}`,
      );
      if (hasSeller && sellerPrice > 0) {
        const lineSeller = sellerPrice * qty;
        const commission = saleCommissionAmount(product.commission, lineSeller);
        stats.sales += qty;
        stats.seller += lineSeller;
        stats.commission += commission;
        pushSaleCommissionSample(stats, qty, lineSeller, commission);
      } else {
        stats.returns += qty;
      }

      for (const service of services) {
        const amount = moneyAmount(service.accrued);
        addService(stats, service.type_id, amount);
        const bucketName = feeBucket(service.type_id);
        if (bucketName === 'reverse') {
          reverseFallback += 1;
          addUnitAmount(
            familyUnits(reverseUnits, familyKey),
            accrual.unit_number,
            amount,
            `reverse-${reverseFallback}`,
          );
        } else if (bucketName === 'logistics') {
          logisticsFallback += 1;
          const fallbackKey = `logistics-${logisticsFallback}`;
          addUnitAmount(
            familyUnits(logisticsUnits, familyKey),
            accrual.unit_number,
            amount,
            fallbackKey,
          );
        } else if (bucketName === 'lastMile') {
          lastMileFallback += 1;
          const fallbackKey = `last-mile-${lastMileFallback}`;
          addUnitAmount(
            familyUnits(lastMileUnits, familyKey),
            accrual.unit_number,
            amount,
            fallbackKey,
          );
        } else if (bucketName === 'dropoff') {
          dropoffFallback += 1;
          addUnitAmount(
            familyUnits(dropoffUnits, familyKey),
            accrual.unit_number,
            amount,
            `dropoff-${dropoffFallback}`,
          );
        }
      }
    }
  }

  for (const accrual of accruals) {
    if (accrual.accrued_category === 'ITEM') {
      for (const feeSku of accrual.item_fees?.fees ?? []) {
        const familyKey = familyOfSku(feeSku.sku, skuToOffer);
        if (!familyKey) continue;
        const stats = bucket(familyKey);
        for (const fee of feeSku.fees ?? []) {
          const amount = moneyAmount(fee.accrued);
          if (fee.type_id === 1) {
            stats.acquiring += amount;
            acquiringFallback += 1;
            addUnitAmount(
              familyUnits(acquiringUnits, familyKey),
              accrual.unit_number,
              amount,
              `acquiring-${acquiringFallback}`,
            );
          } else if (fee.type_id != null && REVERSE_TYPES.has(fee.type_id)) {
            stats.reverse += amount;
            reverseFallback += 1;
            addUnitAmount(
              familyUnits(reverseUnits, familyKey),
              accrual.unit_number,
              amount,
              `item-reverse-${reverseFallback}`,
            );
          } else if (fee.type_id != null && LOGISTICS_TYPES.has(fee.type_id)) {
            stats.logistics += amount;
            logisticsFallback += 1;
            const fallbackKey = `item-logistics-${logisticsFallback}`;
            addUnitAmount(
              familyUnits(logisticsUnits, familyKey),
              accrual.unit_number,
              amount,
              fallbackKey,
            );
            rememberUnitQty(
              familyUnits(logisticsQty, familyKey),
              seenLogisticsQty,
              accrual.unit_number,
              feeSku.sku,
              1,
              fallbackKey,
            );
          } else if (fee.type_id != null && LAST_MILE_TYPES.has(fee.type_id)) {
            stats.lastMile += amount;
            lastMileFallback += 1;
            const fallbackKey = `item-last-mile-${lastMileFallback}`;
            addUnitAmount(
              familyUnits(lastMileUnits, familyKey),
              accrual.unit_number,
              amount,
              fallbackKey,
            );
            rememberUnitQty(
              familyUnits(lastMileQty, familyKey),
              seenLastMileQty,
              accrual.unit_number,
              feeSku.sku,
              1,
              fallbackKey,
            );
          }
        }
      }
      continue;
    }

    if (accrual.accrued_category !== 'NON_ITEM') continue;
    const typeId = accrual.non_item_fee?.type_id;
    if (typeId == null || !PENALTY_TYPES.has(typeId)) continue;
    const amount = moneyAmount(accrual.non_item_fee?.accrued);
    const familyKey = accrual.unit_number ? unitToFamily.get(accrual.unit_number) : undefined;
    if (familyKey) {
      const stats = bucket(familyKey);
      stats.penalty += amount;
      stats.samples.penalty.push(Math.abs(amount));
    } else cabinetPenalty += amount;
  }

  for (const [familyKey, stats] of families) {
    stats.samples.reverse = unitSamples(reverseUnits.get(familyKey));
    stats.samples.logistics = unitSamplesPerItem(
      logisticsUnits.get(familyKey),
      logisticsQty.get(familyKey),
    );
    stats.samples.lastMile = unitSamplesPerItem(
      lastMileUnits.get(familyKey),
      lastMileQty.get(familyKey),
    );
    stats.samples.dropoff = unitSamples(dropoffUnits.get(familyKey));
    stats.samples.acquiring = unitSamples(acquiringUnits.get(familyKey));
  }

  return { families, cabinetPenalty };
}

function postingMean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export type FamilyInputLocks = Partial<Record<keyof FamilyInputs, boolean>>;

/** Поля, которые заполняет анализ Ozon (не себестоимость и не труд). */
export const FAMILY_ANALYZE_FIELD_KEYS: Array<keyof FamilyInputs> = [
  'price',
  'commissionRate',
  'acquiringRate',
  'dropoff',
  'logistics',
  'lastMile',
  'reverse',
  'penalty',
];

export function isFamilyAnalyzeField(key: string): key is keyof FamilyInputs {
  return (FAMILY_ANALYZE_FIELD_KEYS as string[]).includes(key);
}

/** Значение одного поля как после полного анализа (без учёта inputLocks). */
export function analyzedInputFieldValue(
  key: keyof FamilyInputs,
  current: FamilyInputs,
  stats: FamilyAccrualStats,
  cardPrices: number[],
): number | null | undefined {
  if (!isFamilyAnalyzeField(key)) return undefined;
  const averaged = applyFamilyAverages(current, stats, cardPrices, {});
  if (stats.sales <= 0 && key !== 'dropoff') return undefined;
  return averaged[key];
}

function keepLocked<K extends keyof FamilyInputs>(
  locks: FamilyInputLocks,
  key: K,
  current: FamilyInputs,
  next: FamilyInputs[K],
): FamilyInputs[K] {
  return locks[key] ? current[key] : next;
}

export function applyFamilyAverages(
  current: FamilyInputs,
  stats: FamilyAccrualStats,
  cardPrices: number[],
  locks: FamilyInputLocks = {},
): FamilyInputs {
  if (stats.sales <= 0) {
    return {
      ...current,
      dropoff: keepLocked(locks, 'dropoff', current, current.dropoff ?? DEFAULT_DROPOFF),
    };
  }

  const cardMedian = median(cardPrices.filter((price) => price > 0));
  const periodAvg = stats.seller / stats.sales;
  return {
    ...current,
    price: keepLocked(locks, 'price', current, cardMedian ?? periodAvg),
    commissionRate: keepLocked(
      locks,
      'commissionRate',
      current,
      stats.seller > 0 && stats.commission > 0
        ? stats.commission / stats.seller
        : (current.commissionRate ?? DEFAULT_COMMISSION_RATE),
    ),
    acquiringRate: keepLocked(
      locks,
      'acquiringRate',
      current,
      stats.seller > 0 ? Math.abs(stats.acquiring) / stats.seller : current.acquiringRate,
    ),
    dropoff: keepLocked(locks, 'dropoff', current, current.dropoff ?? DEFAULT_DROPOFF),
    logistics: keepLocked(locks, 'logistics', current, postingMean(stats.samples.logistics)),
    lastMile: keepLocked(locks, 'lastMile', current, postingMean(stats.samples.lastMile)),
    reverse: keepLocked(locks, 'reverse', current, Math.abs(stats.reverse) / stats.sales),
    penalty: keepLocked(locks, 'penalty', current, Math.abs(stats.penalty) / stats.sales),
  };
}
