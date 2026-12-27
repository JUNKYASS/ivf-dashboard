export type TaxProfile = {
  usnRate: number;
  vatRate: number;
  minTaxRate: number;
  targetMargin: number;
};

export type FamilyInputs = {
  price: number | null;
  cost: number | null;
  commissionRate: number | null;
  acquiringRate: number | null;
  dropoff: number | null;
  logistics: number | null;
  lastMile: number | null;
  reverse: number | null;
  penalty: number | null;
  laborCost: number | null;
};

export type UnitEconomicsResult = {
  commissionRub: number | null;
  acquiringRub: number | null;
  ozonTotal: number | null;
  payout: number | null;
  vatOut: number | null;
  vatInCost: number | null;
  vatInOzon: number | null;
  vatPayable: number | null;
  incomeExVat: number | null;
  profitBeforeUsn: number | null;
  usnOnProfit: number | null;
  minTax: number | null;
  usnPaid: number | null;
  net: number | null;
  margin: number | null;
  deviationFromTarget: number | null;
  priceForTarget: number | null;
  baseMargin: number | null;
  regime: string;
};

export const DEFAULT_COMMISSION_RATE = 0.5;
export const DEFAULT_DROPOFF = 10;

export const EMPTY_FAMILY_INPUTS: FamilyInputs = {
  price: null,
  cost: null,
  commissionRate: DEFAULT_COMMISSION_RATE,
  acquiringRate: null,
  dropoff: DEFAULT_DROPOFF,
  logistics: null,
  lastMile: null,
  reverse: null,
  penalty: null,
  laborCost: null,
};

function num(value: number | null | undefined, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function vatIn(gross: number, vatRate: number): number {
  return (gross * vatRate) / (1 + vatRate);
}

function emptyResult(regime: string): UnitEconomicsResult {
  return {
    commissionRub: null,
    acquiringRub: null,
    ozonTotal: null,
    payout: null,
    vatOut: null,
    vatInCost: null,
    vatInOzon: null,
    vatPayable: null,
    incomeExVat: null,
    profitBeforeUsn: null,
    usnOnProfit: null,
    minTax: null,
    usnPaid: null,
    net: null,
    margin: null,
    deviationFromTarget: null,
    priceForTarget: null,
    baseMargin: null,
    regime,
  };
}

function usnLabel(usnRate: number): string {
  return `УСН ${Math.round(usnRate * 100)}%`;
}

function minTaxLabel(minTaxRate: number): string {
  return `минималка ${Math.round(minTaxRate * 100)}%`;
}

/** Цена, при которой чистая / цена = target. Формулы Excel B44/B45. */
function priceForMargin(
  tax: TaxProfile,
  cost: number,
  commissionRate: number,
  acquiringRate: number,
  fixedFees: number,
  labor: number,
  useMinTax: boolean,
): number | null {
  const vatK = 1 / (1 + tax.vatRate);
  const variable = 1 - commissionRate - acquiringRate;
  if (useMinTax) {
    const denom = vatK * (1 - tax.minTaxRate - commissionRate - acquiringRate) - tax.targetMargin;
    if (denom <= 0) return null;
    return (vatK * (cost + fixedFees) + labor) / denom;
  }
  const keep = (1 - tax.usnRate) * vatK;
  const denom = keep * variable - tax.targetMargin;
  if (denom <= 0) return null;
  return (keep * (cost + fixedFees) + labor) / denom;
}

export function calculateUnitEconomics(inputs: FamilyInputs, tax: TaxProfile): UnitEconomicsResult {
  if (inputs.cost == null || !Number.isFinite(inputs.cost)) {
    return emptyResult('нет себестоимости');
  }
  if (inputs.price == null || !Number.isFinite(inputs.price)) {
    return emptyResult('нет цены');
  }

  const price = inputs.price;
  const cost = inputs.cost;
  const commissionRate = num(inputs.commissionRate, DEFAULT_COMMISSION_RATE);
  const acquiringRate = num(inputs.acquiringRate);
  const dropoff = num(inputs.dropoff, DEFAULT_DROPOFF);
  const logistics = num(inputs.logistics);
  const lastMile = num(inputs.lastMile);
  const reverse = num(inputs.reverse);
  const penalty = num(inputs.penalty);
  const labor = num(inputs.laborCost);
  const fixedFees = dropoff + logistics + lastMile + reverse + penalty;

  const commissionRub = price * commissionRate;
  const acquiringRub = price * acquiringRate;
  const ozonTotal = commissionRub + acquiringRub + fixedFees;
  const payout = price - ozonTotal;
  const vatOut = vatIn(price, tax.vatRate);
  const vatInCost = vatIn(cost, tax.vatRate);
  const vatInOzon = vatIn(ozonTotal, tax.vatRate);
  const vatPayable = vatOut - vatInCost - vatInOzon;
  const incomeExVat = price - vatOut;
  const profitBeforeUsn = incomeExVat - (cost - vatInCost) - (ozonTotal - vatInOzon);
  const usnOnProfit = Math.max(profitBeforeUsn, 0) * tax.usnRate;
  const minTax = incomeExVat * tax.minTaxRate;
  const usnPaid = Math.max(usnOnProfit, minTax);
  const net = payout - cost - vatPayable - usnPaid - labor;
  const margin = price === 0 ? null : net / price;
  const minTaxWins = usnOnProfit < minTax;
  const regime = minTaxWins ? minTaxLabel(tax.minTaxRate) : usnLabel(tax.usnRate);
  const baseMargin = incomeExVat === 0 ? null : profitBeforeUsn / incomeExVat;
  const priceForTarget = priceForMargin(
    tax,
    cost,
    commissionRate,
    acquiringRate,
    fixedFees,
    labor,
    minTaxWins,
  );

  return {
    commissionRub,
    acquiringRub,
    ozonTotal,
    payout,
    vatOut,
    vatInCost,
    vatInOzon,
    vatPayable,
    incomeExVat,
    profitBeforeUsn,
    usnOnProfit,
    minTax,
    usnPaid,
    net,
    margin,
    deviationFromTarget: margin == null ? null : margin - tax.targetMargin,
    priceForTarget,
    baseMargin,
    regime,
  };
}

export function mergeFamilyInputs(base: FamilyInputs, patch: Partial<FamilyInputs>): FamilyInputs {
  return {
    price: patch.price !== undefined ? patch.price : base.price,
    cost: patch.cost !== undefined ? patch.cost : base.cost,
    commissionRate: patch.commissionRate !== undefined ? patch.commissionRate : base.commissionRate,
    acquiringRate: patch.acquiringRate !== undefined ? patch.acquiringRate : base.acquiringRate,
    dropoff: patch.dropoff !== undefined ? patch.dropoff : base.dropoff,
    logistics: patch.logistics !== undefined ? patch.logistics : base.logistics,
    lastMile: patch.lastMile !== undefined ? patch.lastMile : base.lastMile,
    reverse: patch.reverse !== undefined ? patch.reverse : base.reverse,
    penalty: patch.penalty !== undefined ? patch.penalty : base.penalty,
    laborCost: patch.laborCost !== undefined ? patch.laborCost : base.laborCost,
  };
}
