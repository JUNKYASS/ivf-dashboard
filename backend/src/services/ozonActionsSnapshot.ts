import { OZON_API_BASE_URL } from '../constants';
import {
  isMainElasticAction,
  toActionMemberships,
  toElasticEntries,
  type ActionMembership,
  type ElasticBoostEntry,
} from './ozonActionsBoost';
import { ozonGet, ozonPost, ozonRequestHeaders } from './ozonHttpClient';

const ACTION_PAGE_LIMIT = 100;
const MAX_ACTION_PAGES = 50;

export type OzonActionSnapshot = {
  entries: ElasticBoostEntry[];
  memberships: ActionMembership[];
  candidates: ElasticBoostEntry[];
};

type OzonAction = {
  id?: number;
  title?: string;
  participating_products_count?: number;
};

type OzonActionsResponse = {
  result?: OzonAction[];
};

type OzonActionProductsResponse = {
  products?: unknown[];
  last_id?: string | number;
  result?: {
    products?: unknown[];
    last_id?: string | number;
  };
};

export type OzonActionProductsPath = '/v2/actions/products' | '/v2/actions/candidates';

export function readActionPage(data: OzonActionProductsResponse): { products: unknown[]; lastId: string } {
  const products = data.products ?? data.result?.products ?? [];
  const lastId = data.last_id ?? data.result?.last_id ?? '';
  return { products, lastId: String(lastId).trim() };
}

export async function fetchActionPage(
  actionId: number,
  path: OzonActionProductsPath,
  headers: Record<string, string>,
): Promise<unknown[]> {
  const products: unknown[] = [];
  let cursor = '';

  for (let page = 0; page < MAX_ACTION_PAGES; page += 1) {
    const data = await ozonPost<OzonActionProductsResponse>(
      `${OZON_API_BASE_URL}${path}`,
      {
        action_id: actionId,
        limit: ACTION_PAGE_LIMIT,
        ...(cursor ? { last_id: cursor } : {}),
      },
      headers,
      { timeout: 60_000 },
    );
    const pageData = readActionPage(data);
    products.push(...pageData.products);

    if (pageData.products.length === 0 || !pageData.lastId || pageData.lastId === cursor) {
      return products;
    }
    if (page === MAX_ACTION_PAGES - 1) {
      throw new Error(`Слишком много страниц в акции ${actionId}. Буст не собран.`);
    }
    cursor = pageData.lastId;
  }

  return products;
}

/** Обход акций Ozon: участники, эластичный буст, кандидаты эластичной акции. */
export async function fetchActionSnapshot(clientId: string, apiKey: string): Promise<OzonActionSnapshot> {
  const headers = ozonRequestHeaders(clientId, apiKey);
  const data = await ozonGet<OzonActionsResponse>(
    `${OZON_API_BASE_URL}/v1/actions`,
    headers,
    { timeout: 60_000 },
  );

  const entries: ElasticBoostEntry[] = [];
  const memberships: ActionMembership[] = [];
  const candidates: ElasticBoostEntry[] = [];

  for (const action of data.result ?? []) {
    const actionId = action.id ?? 0;
    if (actionId <= 0) continue;
    const title = action.title ?? '';
    const participants = action.participating_products_count ?? 0;
    const mainElastic = isMainElasticAction(title);

    if (participants > 0) {
      const products = await fetchActionPage(actionId, '/v2/actions/products', headers);
      memberships.push(...toActionMemberships(actionId, title, products));
      if (mainElastic) {
        entries.push(...toElasticEntries(actionId, title, products));
      }
    }

    if (mainElastic) {
      const candidateProducts = await fetchActionPage(actionId, '/v2/actions/candidates', headers);
      candidates.push(...toElasticEntries(actionId, title, candidateProducts));
    }
  }

  return { entries, memberships, candidates };
}