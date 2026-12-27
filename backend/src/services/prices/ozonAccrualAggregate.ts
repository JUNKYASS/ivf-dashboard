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

const SALE_DROPOFF = 16;
const SALE_LOGISTICS = 32;
const SALE_LAST_MILE = new Set([29, 98]);
const REVERSE_TYPES = new Set([45, 59]);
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

function pushSaleSamples(
  stats: FamilyAccrualStats,
  qty: number,
  sellerPrice: number,
  commission: number,
  services: AccrualService[],
): void {
  let dropoff = 0;
  let logistics = 0;
  let lastMile = 0;
  for (const service of services) {
    const amount = Math.abs(moneyAmount(service.accrued));
    if (service.type_id === SALE_DROPOFF) dropoff += amount;
    else if (service.type_id === SALE_LOGISTICS) logistics += amount;
    else if (service.type_id != null && SALE_LAST_MILE.has(service.type_id)) lastMile += amount;
  }
  const units = Math.max(1, Math.round(qty));
  for (let i = 0; i < units; i += 1) {
    stats.samples.commissionRate.push(sellerPrice > 0 ? commission / sellerPrice : 0);
    stats.samples.dropoff.push(dropoff / units);
    stats.samples.logistics.push(logistics / units);
    stats.samples.lastMile.push(lastMile / units);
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
    dropoff: spreadOf(stats.samples.dropoff, Math.abs(stats.dropoff) / stats.sales),
    logistics: spreadOf(stats.samples.logistics, Math.abs(stats.logistics) / stats.sales),
    lastMile: spreadOf(stats.samples.lastMile, Math.abs(stats.lastMile) / stats.sales),
    reverse: spreadOf(stats.samples.reverse),
    penalty: spreadOf(stats.samples.penalty),
  };
}

export function saleCommissionAmount(
  commission: AccrualProduct['commission'],
  sellerPrice: number,
): number {
  if (!commission || !(sellerPrice > 0)) return 0;
  if (commission.sale_commission != null) {
    return Math.abs(moneyAmount(commission.sale_commission));
  }
  const field = Math.abs(moneyAmount(commission.commission));
  const saleAmount = commission.sale_amount != null ? moneyAmount(commission.sale_amount) : null;
  if (saleAmount != null && saleAmount + 0.009 < sellerPrice) {
    return sellerPrice - saleAmount + field;
  }
  return field;
}

function familyOfSku(sku: number | undefined, skuToOffer: Map<number, string>): string | null {
  if (sku == null) return null;
  return parseFamilyKey(skuToOffer.get(Number(sku)));
}

function addService(stats: FamilyAccrualStats, typeId: number | undefined, amount: number): void {
  if (typeId === SALE_DROPOFF) stats.dropoff += amount;
  else if (typeId === SALE_LOGISTICS) stats.logistics += amount;
  else if (typeId != null && SALE_LAST_MILE.has(typeId)) stats.lastMile += amount;
  else if (typeId != null && REVERSE_TYPES.has(typeId)) stats.reverse += amount;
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
  const acquiringUnits = new Map<string, Map<string, number>>();
  let reverseFallback = 0;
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

      if (hasSeller && sellerPrice > 0) {
        const commission = saleCommissionAmount(product.commission, sellerPrice);
        stats.sales += qty;
        stats.seller += sellerPrice * qty;
        stats.commission += commission * qty;
        for (const service of services) {
          addService(stats, service.type_id, moneyAmount(service.accrued));
        }
        pushSaleSamples(stats, qty, sellerPrice, commission, services);
        if (accrual.unit_number) unitToFamily.set(accrual.unit_number, familyKey);
        for (const service of services) {
          if (service.type_id != null && REVERSE_TYPES.has(service.type_id)) {
            reverseFallback += 1;
            addUnitAmount(
              familyUnits(reverseUnits, familyKey),
              accrual.unit_number,
              moneyAmount(service.accrued),
              `sale-reverse-${reverseFallback}`,
            );
          }
        }
      } else {
        stats.returns += qty;
        const deliveryTotal = moneyAmount(product.delivery?.total_accrued);
        reverseFallback += 1;
        if (services.length === 0) {
          stats.reverse += deliveryTotal;
          addUnitAmount(
            familyUnits(reverseUnits, familyKey),
            accrual.unit_number,
            deliveryTotal,
            `return-${reverseFallback}`,
          );
        } else {
          let reverseAmount = 0;
          for (const service of services) {
            const amount = moneyAmount(service.accrued);
            stats.reverse += amount;
            reverseAmount += amount;
          }
          addUnitAmount(
            familyUnits(reverseUnits, familyKey),
            accrual.unit_number,
            reverseAmount,
            `return-${reverseFallback}`,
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
    stats.samples.acquiring = unitSamples(acquiringUnits.get(familyKey));
  }

  return { families, cabinetPenalty };
}

export function applyFamilyAverages(
  current: FamilyInputs,
  stats: FamilyAccrualStats,
  cardPrices: number[],
): FamilyInputs {
  if (stats.sales <= 0) {
    return { ...current, dropoff: current.dropoff ?? DEFAULT_DROPOFF };
  }

  const cardMedian = median(cardPrices.filter((price) => price > 0));
  const periodAvg = stats.seller / stats.sales;
  return {
    ...current,
    price: cardMedian ?? periodAvg,
    commissionRate: stats.seller > 0 && stats.commission > 0
      ? stats.commission / stats.seller
      : (current.commissionRate ?? DEFAULT_COMMISSION_RATE),
    acquiringRate: stats.seller > 0 ? Math.abs(stats.acquiring) / stats.seller : current.acquiringRate,
    dropoff: current.dropoff ?? DEFAULT_DROPOFF,
    logistics: Math.abs(stats.logistics) / stats.sales,
    lastMile: Math.abs(stats.lastMile) / stats.sales,
    reverse: Math.abs(stats.reverse) / stats.sales,
    penalty: Math.abs(stats.penalty) / stats.sales,
  };
}
