import axios from 'axios';
import { OZON_API_BASE_URL, WB_CONTENT_API_BASE_URL, YM_API_BASE_URL } from '../../constants';
import { getStoreCredentials } from '../marketplaceEnvService';
import { ozonPost, ozonRequestHeaders } from '../ozonHttpClient';
import { fetchYmBusinessId, ymHeaders } from '../ymApiUtils';
import { STORES } from '../../stores/registry';
import { toPoolArticle } from './channels';

async function ozonArticles(storeId: 'ivf' | 'tk'): Promise<string[]> {
  const credentials = getStoreCredentials(storeId);
  if (!credentials.ozonClientId || !credentials.ozonApiKey) return [];
  const headers = ozonRequestHeaders(credentials.ozonClientId, credentials.ozonApiKey);
  const out: string[] = [];
  let lastId = '';
  for (let page = 0; page < 30; page += 1) {
    const data = await ozonPost<{ result?: { items?: Array<{ offer_id?: string }>; last_id?: string } }>(
      `${OZON_API_BASE_URL}/v3/product/list`,
      { filter: { visibility: 'ALL' }, limit: 1000, last_id: lastId },
      headers,
    );
    const items = data.result?.items ?? [];
    for (const item of items) {
      if (item.offer_id) out.push(toPoolArticle(item.offer_id, storeId));
    }
    lastId = data.result?.last_id ?? '';
    if (items.length < 1000 || !lastId) break;
  }
  return out;
}

async function wbArticles(storeId: 'ivf' | 'tk'): Promise<string[]> {
  const token = getStoreCredentials(storeId).wbApiToken;
  if (!token) return [];
  const out: string[] = [];
  let cursor: Record<string, unknown> = { limit: 100 };
  for (let page = 0; page < 80; page += 1) {
    const data = (
      await axios.post<{
        cards?: Array<{ vendorCode?: string }>;
        cursor?: { updatedAt?: string; nmID?: number };
      }>(
        `${WB_CONTENT_API_BASE_URL}/content/v2/get/cards/list`,
        { settings: { cursor, filter: { withPhoto: -1 } } },
        { headers: { Authorization: token }, timeout: 60_000 },
      )
    ).data;
    const cards = data.cards ?? [];
    for (const card of cards) {
      if (card.vendorCode) out.push(toPoolArticle(card.vendorCode, storeId));
    }
    if (cards.length < 100) break;
    if (!data.cursor?.updatedAt || data.cursor.nmID === undefined) break;
    cursor = { limit: 100, updatedAt: data.cursor.updatedAt, nmID: data.cursor.nmID };
    await new Promise((resolve) => setTimeout(resolve, 650));
  }
  return out;
}

async function ymArticles(storeId: 'ivf' | 'tk'): Promise<string[]> {
  const token = getStoreCredentials(storeId).ymApiToken;
  if (!token) return [];
  const businessId = await fetchYmBusinessId(token);
  const out: string[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 80; page += 1) {
    const data = (
      await axios.post<{
        result?: { offerMappings?: Array<{ offer?: { offerId?: string } }>; paging?: { nextPageToken?: string } };
      }>(
        `${YM_API_BASE_URL}/v2/businesses/${businessId}/offer-mappings`,
        {},
        { headers: ymHeaders(token), params: { limit: 200, ...(pageToken ? { page_token: pageToken } : {}) }, timeout: 60_000 },
      )
    ).data;
    for (const mapping of data.result?.offerMappings ?? []) {
      if (mapping.offer?.offerId) out.push(toPoolArticle(mapping.offer.offerId, storeId));
    }
    pageToken = data.result?.paging?.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

export async function scanMarketplaceArticles(): Promise<string[]> {
  const chunks = await Promise.all(
    STORES.flatMap((store) => [ozonArticles(store.id), wbArticles(store.id), ymArticles(store.id)]),
  );
  return [...new Set(chunks.flat().map((article) => article.trim()).filter(Boolean))];
}
