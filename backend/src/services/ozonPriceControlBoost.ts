import {
  mergeBoostIntoRows,
  type BoostPriceSource,
} from './ozonActionsBoost';
import { fetchActionSnapshot } from './ozonActionsSnapshot';
import {
  classifyOzonPrice,
  type PriceControlRow,
  type PriceControlStatus,
} from './priceControlService';

export type PriceControlBoostRequestRow = {
  offerId: string;
  productId: number;
  price: number;
  minPrice: number | null;
  status: PriceControlStatus;
};

export type PriceControlBoostPatch = Pick<
  PriceControlRow,
  'offerId' | 'boost' | 'actions' | 'elasticFit' | 'status'
>;

function toBoostSources(rows: PriceControlRow[]): BoostPriceSource[] {
  const sources: BoostPriceSource[] = [];
  for (const row of rows) {
    if (row.productId <= 0 || !row.offerId.trim()) continue;
    sources.push({
      offerId: row.offerId,
      productId: row.productId,
      price: row.price,
      minPrice: row.minPrice ?? 0,
    });
  }
  return sources;
}

function toMergeRows(slim: PriceControlBoostRequestRow[]): PriceControlRow[] {
  return slim.map((row) => ({
    offerId: row.offerId,
    productId: row.productId,
    sku: null,
    name: null,
    price: row.price,
    minPrice: row.minPrice,
    deviationRub: null,
    deviationPercent: null,
    status: row.status,
  }));
}

function toPatches(rows: PriceControlRow[]): PriceControlBoostPatch[] {
  return rows.map((row) => ({
    offerId: row.offerId,
    boost: row.boost ?? null,
    actions: row.actions,
    elasticFit: row.elasticFit ?? null,
    status: row.status,
  }));
}

export type OzonBoostEnrichResult = {
  patches: PriceControlBoostPatch[];
  boostStatus: 'ok' | 'unavailable';
  boostError: string | null;
  boostFetchedAt: string | null;
};

const MAX_BOOST_ROWS = 500;

/** Буст только по переданным строкам (обычно «ждут медиану»), не весь кабинет. */
export async function enrichOzonRowsWithBoost(
  clientId: string,
  apiKey: string,
  slimRows: PriceControlBoostRequestRow[],
): Promise<OzonBoostEnrichResult> {
  if (slimRows.length > MAX_BOOST_ROWS) {
    return {
      patches: [],
      boostStatus: 'unavailable',
      boostError: `Слишком много товаров за раз (${slimRows.length}). Максимум ${MAX_BOOST_ROWS}.`,
      boostFetchedAt: null,
    };
  }

  const rows = toMergeRows(slimRows);
  try {
    const snapshot = await fetchActionSnapshot(clientId, apiKey);
    const merged = mergeBoostIntoRows(
      toBoostSources(rows),
      rows,
      snapshot.entries,
      classifyOzonPrice,
      snapshot.memberships,
      snapshot.candidates,
    ) as PriceControlRow[];

    return {
      patches: toPatches(merged),
      boostStatus: 'ok',
      boostError: null,
      boostFetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      patches: [],
      boostStatus: 'unavailable',
      boostError: error instanceof Error ? error.message : 'Не удалось получить акции Ozon',
      boostFetchedAt: null,
    };
  }
}