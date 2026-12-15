export type PriceBoostSignal = 'raise' | 'hold';

export type PriceBoost = {
  actionId: number;
  actionTitle: string;
  currentBoost: number;
  minBoost: number;
  maxBoost: number;
  priceMinElastic: number | null;
  priceMaxElastic: number | null;
  signal: PriceBoostSignal | null;
};

export type ElasticBoostEntry = {
  productId: number;
  actionId: number;
  actionTitle: string;
  currentBoost: number;
  minBoost: number;
  maxBoost: number;
  priceMinElastic: number | null;
  priceMaxElastic: number | null;
  quarantined: boolean;
};

export type BoostPriceSource = {
  offerId: string;
  productId: number;
  price: number;
  minPrice: number;
};

export type BoostCorridorStatus = 'low' | 'high' | 'no_limit' | 'ok';

export type BoostRowStatus = BoostCorridorStatus | 'raise';

export type ActionMembership = {
  productId: number;
  actionId: number;
  actionTitle: string;
};

export type PriceActionRef = {
  actionId: number;
  actionTitle: string;
};

export type ElasticCandidateFit = {
  actionId: number;
  actionTitle: string;
  priceMinElastic: number;
  fitsMinBoost: boolean;
};

export type BoostRow = {
  offerId: string;
  productId: number;
  sku: number | null;
  name: string | null;
  price: number;
  minPrice: number | null;
  deviationRub: number | null;
  deviationPercent: number | null;
  status: BoostRowStatus;
  boost?: PriceBoost | null;
  actions?: PriceActionRef[];
  elasticFit?: ElasticCandidateFit | null;
};

const STATUS_ORDER: Record<BoostRowStatus, number> = {
  raise: 0,
  low: 1,
  high: 2,
  no_limit: 3,
  ok: 4,
};

export function parseBoostMoney(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (value && typeof value === 'object' && 'amount' in value) {
    return parseBoostMoney((value as { amount: unknown }).amount);
  }
  return null;
}

function parseBoostPercent(value: unknown): number {
  const parsed = parseBoostMoney(value);
  return parsed ?? 0;
}

function positiveMoney(value: number | null): number | null {
  if (value == null || value <= 0) return null;
  return value;
}

function ltMoney(left: number, right: number): boolean {
  return Math.round(left * 100) < Math.round(right * 100);
}

function lteMoney(left: number, right: number): boolean {
  return Math.round(left * 100) <= Math.round(right * 100);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundPercent(value: number): number {
  return Math.round(value * 10) / 10;
}

export function isMainElasticAction(title: string): boolean {
  return title.trim().toLowerCase().startsWith('эластичный бустинг');
}

export function toActionMemberships(
  actionId: number,
  actionTitle: string,
  products: unknown[],
): ActionMembership[] {
  const title = actionTitle.trim() || `Акция ${actionId}`;
  const seen = new Set<number>();
  const memberships: ActionMembership[] = [];

  for (const productId of productIdsOf(products)) {
    if (seen.has(productId)) continue;
    seen.add(productId);
    memberships.push({ productId, actionId, actionTitle: title });
  }

  return memberships;
}

function productIdsOf(products: unknown[]): number[] {
  const ids: number[] = [];
  for (const raw of products) {
    if (!raw || typeof raw !== 'object') continue;
    const id = (raw as { id?: unknown }).id;
    const productId = typeof id === 'number' ? id : Number(id);
    if (Number.isFinite(productId) && productId > 0) ids.push(productId);
  }
  return ids;
}

export function toElasticEntries(
  actionId: number,
  actionTitle: string,
  products: unknown[],
): ElasticBoostEntry[] {
  const title = actionTitle.trim() || `Акция ${actionId}`;
  const entries: ElasticBoostEntry[] = [];

  for (const raw of products) {
    if (!raw || typeof raw !== 'object') continue;
    const product = raw as Record<string, unknown>;
    const productId = typeof product.id === 'number' ? product.id : Number(product.id);
    if (!Number.isFinite(productId) || productId <= 0) continue;

    const currentBoost = parseBoostPercent(product.current_boost);
    const minBoost = parseBoostPercent(product.min_boost);
    const maxBoost = parseBoostPercent(product.max_boost);
    const priceMinElastic = positiveMoney(parseBoostMoney(product.price_min_elastic));
    const priceMaxElastic = positiveMoney(parseBoostMoney(product.price_max_elastic));
    if (!(maxBoost > 0 || priceMinElastic != null)) continue;

    entries.push({
      productId,
      actionId,
      actionTitle: title,
      currentBoost,
      minBoost,
      maxBoost,
      priceMinElastic,
      priceMaxElastic,
      quarantined: product.is_quarantined === true,
    });
  }

  return entries;
}

function preferMainElastic(next: ElasticBoostEntry, previous: ElasticBoostEntry): boolean {
  const nextOpen = next.actionTitle.toLowerCase().includes('без ограничения');
  const previousOpen = previous.actionTitle.toLowerCase().includes('без ограничения');
  if (nextOpen !== previousOpen) return nextOpen;
  return next.actionId < previous.actionId;
}

/** Буст берём только из акции, название которой начинается с «Эластичный бустинг». */
export function pickMainElastic(entries: ElasticBoostEntry[]): ElasticBoostEntry[] {
  const byProduct = new Map<number, ElasticBoostEntry>();
  for (const entry of entries) {
    if (!isMainElasticAction(entry.actionTitle)) continue;
    const previous = byProduct.get(entry.productId);
    if (!previous || preferMainElastic(entry, previous)) {
      byProduct.set(entry.productId, entry);
    }
  }
  return [...byProduct.values()];
}

function actionsByProduct(memberships: ActionMembership[]): Map<number, PriceActionRef[]> {
  const grouped = new Map<number, Map<number, PriceActionRef>>();
  for (const membership of memberships) {
    let bucket = grouped.get(membership.productId);
    if (!bucket) {
      bucket = new Map();
      grouped.set(membership.productId, bucket);
    }
    bucket.set(membership.actionId, {
      actionId: membership.actionId,
      actionTitle: membership.actionTitle,
    });
  }

  const result = new Map<number, PriceActionRef[]>();
  for (const [productId, bucket] of grouped) {
    result.set(
      productId,
      [...bucket.values()].sort((left, right) => left.actionTitle.localeCompare(right.actionTitle, 'ru')),
    );
  }
  return result;
}

export function boostSignal(entry: ElasticBoostEntry, limitPrice: number): PriceBoostSignal | null {
  if (entry.priceMinElastic != null && limitPrice > 0 && ltMoney(entry.priceMinElastic, limitPrice)) {
    return 'raise';
  }
  if (entry.quarantined) return null;
  if (entry.maxBoost > 0 && entry.currentBoost >= entry.maxBoost) return 'hold';
  return null;
}

function toPriceBoost(entry: ElasticBoostEntry, limitPrice: number): PriceBoost {
  return {
    actionId: entry.actionId,
    actionTitle: entry.actionTitle,
    currentBoost: entry.currentBoost,
    minBoost: entry.minBoost,
    maxBoost: entry.maxBoost,
    priceMinElastic: entry.priceMinElastic,
    priceMaxElastic: entry.priceMaxElastic,
    signal: boostSignal(entry, limitPrice),
  };
}

function deviation(price: number, minPrice: number): { rub: number; percent: number } {
  return {
    rub: roundMoney(price - minPrice),
    percent: roundPercent(((price - minPrice) / minPrice) * 100),
  };
}

function compareBoostRows(left: BoostRow, right: BoostRow): number {
  const statusDiff = STATUS_ORDER[left.status] - STATUS_ORDER[right.status];
  if (statusDiff !== 0) return statusDiff;

  const leftBoost = left.boost?.currentBoost;
  const rightBoost = right.boost?.currentBoost;
  if (leftBoost != null && rightBoost != null && leftBoost !== rightBoost) {
    return leftBoost - rightBoost;
  }

  if (left.status === 'no_limit') {
    return left.offerId.localeCompare(right.offerId, 'ru');
  }

  const leftAbs = Math.abs(Math.round((left.price - (left.minPrice ?? 0)) * 100));
  const rightAbs = Math.abs(Math.round((right.price - (right.minPrice ?? 0)) * 100));
  if (rightAbs !== leftAbs) return rightAbs - leftAbs;
  return left.offerId.localeCompare(right.offerId, 'ru');
}

export function mergeBoostIntoRows(
  items: BoostPriceSource[],
  rows: BoostRow[],
  entries: ElasticBoostEntry[],
  classify: (price: number, minPrice: number) => BoostCorridorStatus,
  memberships: ActionMembership[] = [],
  candidates: ElasticBoostEntry[] = [],
): BoostRow[] {
  const itemsByProduct = new Map<number, BoostPriceSource>();
  for (const item of items) {
    if (item.productId > 0 && item.offerId.trim()) itemsByProduct.set(item.productId, item);
  }

  const rowsByProduct = new Map<number, BoostRow>();
  const unmatched: BoostRow[] = [];
  for (const row of rows) {
    if (row.productId > 0) rowsByProduct.set(row.productId, row);
    else unmatched.push(row);
  }

  const actionMap = actionsByProduct(memberships);
  const elasticMap = new Map(pickMainElastic(entries).map((entry) => [entry.productId, entry]));
  const productIds = new Set<number>([...actionMap.keys(), ...elasticMap.keys()]);

  for (const productId of productIds) {
    const item = itemsByProduct.get(productId);
    if (!item) continue;

    const actions = actionMap.get(productId) ?? [];
    const elastic = elasticMap.get(productId);
    const boost = elastic ? toPriceBoost(elastic, item.minPrice) : null;
    const existing = rowsByProduct.get(productId);
    if (existing) {
      if (actions.length > 0) existing.actions = actions;
      if (boost) existing.boost = boost;
      if (boost?.signal === 'raise' && existing.status === 'ok') existing.status = 'raise';
      continue;
    }

    if (!boost || boost.signal !== 'raise') continue;
    if (classify(item.price, item.minPrice) !== 'ok') continue;

    const limited = item.minPrice > 0;
    const delta = limited ? deviation(item.price, item.minPrice) : null;
    rowsByProduct.set(productId, {
      offerId: item.offerId,
      productId,
      sku: null,
      name: null,
      price: item.price,
      minPrice: limited ? item.minPrice : null,
      deviationRub: delta?.rub ?? null,
      deviationPercent: delta?.percent ?? null,
      status: 'raise',
      boost,
      actions,
    });
  }

  for (const candidate of pickMainElastic(candidates)) {
    if (elasticMap.has(candidate.productId) || candidate.priceMinElastic == null) continue;
    const existing = rowsByProduct.get(candidate.productId);
    const item = itemsByProduct.get(candidate.productId);
    if (!existing || !item) continue;
    existing.elasticFit = {
      actionId: candidate.actionId,
      actionTitle: candidate.actionTitle,
      priceMinElastic: candidate.priceMinElastic,
      fitsMinBoost: lteMoney(item.price, candidate.priceMinElastic),
    };
  }

  return [...unmatched, ...rowsByProduct.values()].sort(compareBoostRows);
}
