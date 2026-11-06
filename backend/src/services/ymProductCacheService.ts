import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { YM_API_BASE_URL } from '../constants';
import type { StoreId } from '../stores/registry';
import { storePaths } from '../stores/storePaths';
import { fetchYmBusinessId, ymHeaders } from './ymApiUtils';
import { normalizeArticle } from './mappingLookupService';

type YmOfferMapping = {
  offer?: {
    offerId?: string;
    pictures?: string[];
  };
};

type YmOfferMappingsResponse = {
  result?: {
    offerMappings?: YmOfferMapping[];
    paging?: { nextPageToken?: string };
  };
};

export type YmProductCacheFile = {
  updatedAt: string;
  imageByOfferId: Record<string, string>;
};

export type YmProductCacheStatus = {
  exists: boolean;
  updatedAt: string | null;
  count: number;
};

const PAGE_LIMIT = 100;
const MIN_REQUEST_INTERVAL_MS = 650;
const MAX_PAGES = 500;

let lastRequestAt = 0;
const memoryCacheByStore = new Map<StoreId, YmProductCacheFile>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function emptyCache(): YmProductCacheFile {
  return {
    updatedAt: '',
    imageByOfferId: {},
  };
}

function normalizeCache(raw: Partial<YmProductCacheFile> | null | undefined): YmProductCacheFile {
  return {
    updatedAt: raw?.updatedAt ?? '',
    imageByOfferId: raw?.imageByOfferId ?? {},
  };
}

export function pickYmImageUrl(pictures: string[] | null | undefined): string | null {
  const first = pictures?.find((url) => typeof url === 'string' && url.trim());
  return first?.trim() || null;
}

function readCacheFromDisk(storeId: StoreId): YmProductCacheFile {
  const filePath = storePaths(storeId).ymProductCache;
  if (!fs.existsSync(filePath)) {
    return emptyCache();
  }

  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return normalizeCache(JSON.parse(raw) as Partial<YmProductCacheFile>);
  } catch {
    return emptyCache();
  }
}

function writeCacheToDisk(storeId: StoreId, cache: YmProductCacheFile): void {
  const filePath = storePaths(storeId).ymProductCache;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(cache, null, 2), 'utf-8');
  fs.renameSync(tempPath, filePath);
  memoryCacheByStore.set(storeId, cache);
}

export function getYmProductCache(storeId: StoreId = 'ivf'): YmProductCacheFile {
  if (!memoryCacheByStore.has(storeId)) {
    memoryCacheByStore.set(storeId, readCacheFromDisk(storeId));
  }
  return memoryCacheByStore.get(storeId)!;
}

export function getYmProductCacheStatus(storeId: StoreId = 'ivf'): YmProductCacheStatus {
  const cache = getYmProductCache(storeId);
  const count = Object.keys(cache.imageByOfferId).length;

  return {
    exists: count > 0,
    updatedAt: cache.updatedAt || null,
    count,
  };
}

export function lookupYmProductImage(offerId: string): string | null {
  const cache = getYmProductCache();
  return cache.imageByOfferId[normalizeArticle(offerId)] ?? null;
}

async function waitForRateLimit(): Promise<void> {
  const elapsed = Date.now() - lastRequestAt;
  if (elapsed < MIN_REQUEST_INTERVAL_MS) {
    await sleep(MIN_REQUEST_INTERVAL_MS - elapsed);
  }
}

async function fetchOfferMappingsPage(
  apiToken: string,
  businessId: number,
  pageToken?: string,
): Promise<YmOfferMappingsResponse['result']> {
  await waitForRateLimit();
  lastRequestAt = Date.now();

  const response = await axios.post<YmOfferMappingsResponse>(
    `${YM_API_BASE_URL}/v2/businesses/${businessId}/offer-mappings`,
    {},
    {
      headers: ymHeaders(apiToken),
      params: {
        limit: PAGE_LIMIT,
        ...(pageToken ? { pageToken } : {}),
      },
      timeout: 60_000,
    },
  );

  return response.data?.result ?? {};
}

export async function syncYmProductCache(
  apiToken: string,
  storeId: StoreId = 'ivf',
): Promise<YmProductCacheStatus> {
  const businessId = await fetchYmBusinessId(apiToken);
  const cache = emptyCache();
  let pageToken: string | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await fetchOfferMappingsPage(apiToken, businessId, pageToken);
    const mappings = result?.offerMappings ?? [];

    for (const mapping of mappings) {
      const offerId = mapping.offer?.offerId?.trim();
      if (!offerId) continue;

      const imageUrl = pickYmImageUrl(mapping.offer?.pictures);
      if (imageUrl) {
        cache.imageByOfferId[normalizeArticle(offerId)] = imageUrl;
      }
    }

    pageToken = result?.paging?.nextPageToken;
    if (!pageToken || mappings.length === 0) break;
  }

  cache.updatedAt = new Date().toISOString();
  writeCacheToDisk(storeId, cache);

  return getYmProductCacheStatus(storeId);
}
