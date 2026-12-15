import axios, { isAxiosError } from 'axios';
import fs from 'fs';
import path from 'path';
import { WB_CONTENT_API_BASE_URL } from '../constants';
import type { StoreId } from '../stores/registry';
import { storePaths } from '../stores/storePaths';
import { normalizeArticle } from './mappingLookupService';

type WbCardPhoto = {
  big?: string;
  c246x328?: string;
  c516x688?: string;
  square?: string;
  tm?: string;
};

type WbCard = {
  nmID?: number;
  imtID?: number;
  vendorCode?: string;
  title?: string;
  updatedAt?: string;
  photos?: WbCardPhoto[];
};

type WbCardsListResponse = {
  cards?: WbCard[];
  cursor?: {
    updatedAt?: string;
    nmID?: number;
    total?: number;
  };
};

type WbContentApiErrorBody = {
  error?: boolean;
  errorText?: string;
};

export type WbTitlesCacheFile = {
  updatedAt: string;
  byArticle: Record<string, string>;
  byNmId: Record<string, string>;
  nmIdByArticle: Record<string, string>;
  articleByNmId: Record<string, string>;
  imtIdByNmId: Record<string, string>;
  nmIdsByImtId: Record<string, string[]>;
  imageByArticle: Record<string, string>;
  imageByNmId: Record<string, string>;
};

export type WbGroupMember = {
  article: string;
  nmId: string;
};

export type WbTitlesCacheStatus = {
  exists: boolean;
  updatedAt: string | null;
  count: number;
};

const PAGE_SIZE = 100;
const MIN_REQUEST_INTERVAL_MS = 650;
const MAX_PAGES = 500;
const MAX_RETRIES = 5;

let lastRequestAt = 0;
const memoryCacheByStore = new Map<StoreId, WbTitlesCacheFile>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function emptyCache(): WbTitlesCacheFile {
  return {
    updatedAt: '',
    byArticle: {},
    byNmId: {},
    nmIdByArticle: {},
    articleByNmId: {},
    imtIdByNmId: {},
    nmIdsByImtId: {},
    imageByArticle: {},
    imageByNmId: {},
  };
}

function normalizeCache(raw: Partial<WbTitlesCacheFile> | null | undefined): WbTitlesCacheFile {
  return {
    updatedAt: raw?.updatedAt ?? '',
    byArticle: raw?.byArticle ?? {},
    byNmId: raw?.byNmId ?? {},
    nmIdByArticle: raw?.nmIdByArticle ?? {},
    articleByNmId: raw?.articleByNmId ?? {},
    imtIdByNmId: raw?.imtIdByNmId ?? {},
    nmIdsByImtId: raw?.nmIdsByImtId ?? {},
    imageByArticle: raw?.imageByArticle ?? {},
    imageByNmId: raw?.imageByNmId ?? {},
  };
}

function pickCardImageUrl(photos: WbCardPhoto[] | undefined): string | null {
  const photo = photos?.[0];
  if (!photo) return null;
  const url =
    photo.c246x328?.trim() ||
    photo.tm?.trim() ||
    photo.square?.trim() ||
    photo.big?.trim() ||
    '';
  return url || null;
}

function readCacheFromDisk(storeId: StoreId): WbTitlesCacheFile {
  const filePath = storePaths(storeId).wbTitlesCache;
  if (!fs.existsSync(filePath)) {
    return emptyCache();
  }

  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return normalizeCache(JSON.parse(raw) as Partial<WbTitlesCacheFile>);
  } catch {
    return emptyCache();
  }
}

function writeCacheToDisk(storeId: StoreId, cache: WbTitlesCacheFile): void {
  const filePath = storePaths(storeId).wbTitlesCache;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(cache, null, 2), 'utf-8');
  fs.renameSync(tempPath, filePath);
  memoryCacheByStore.set(storeId, cache);
}

export function getWbTitlesCache(storeId: StoreId = 'ivf'): WbTitlesCacheFile {
  if (!memoryCacheByStore.has(storeId)) {
    memoryCacheByStore.set(storeId, readCacheFromDisk(storeId));
  }
  return memoryCacheByStore.get(storeId)!;
}

export function getWbTitlesCacheStatus(storeId: StoreId = 'ivf'): WbTitlesCacheStatus {
  const cache = getWbTitlesCache(storeId);
  const count = Object.keys(cache.byArticle).length;

  return {
    exists: count > 0,
    updatedAt: cache.updatedAt || null,
    count,
  };
}

export function lookupWbProductTitle(article: string, nmId?: number): string | null {
  const cache = getWbTitlesCache();
  const byArticle = cache.byArticle[normalizeArticle(article)];
  if (byArticle) return byArticle;

  if (nmId !== undefined) {
    return cache.byNmId[String(nmId)] ?? null;
  }

  return null;
}

export function resolveWbNmIdFromCache(
  cache: Pick<WbTitlesCacheFile, 'nmIdByArticle' | 'byArticle' | 'byNmId'>,
  article: string,
): string | null {
  const trimmed = article.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return trimmed;

  const articleKey = normalizeArticle(trimmed);
  const fromMap = cache.nmIdByArticle[articleKey];
  if (fromMap) return fromMap;

  const title = cache.byArticle[articleKey];
  if (!title) return null;

  for (const [nmId, nmTitle] of Object.entries(cache.byNmId)) {
    if (nmTitle === title) return nmId;
  }

  return null;
}

export function lookupWbNmId(article: string): string | null {
  return resolveWbNmIdFromCache(getWbTitlesCache(), article);
}

export function listWbGroupMembers(nmId: string): WbGroupMember[] {
  return listWbGroupMembersFromCache(getWbTitlesCache(), nmId);
}

export function listWbGroupMembersFromCache(
  cache: Pick<WbTitlesCacheFile, 'imtIdByNmId' | 'nmIdsByImtId' | 'articleByNmId'>,
  nmId: string,
): WbGroupMember[] {
  const imtId = cache.imtIdByNmId[nmId];
  const nmIds = imtId ? cache.nmIdsByImtId[imtId] ?? [nmId] : [nmId];

  return nmIds.map((memberNmId) => ({
    nmId: memberNmId,
    article: cache.articleByNmId[memberNmId] ?? memberNmId,
  }));
}

export function lookupWbProductImage(article: string, nmId?: number): string | null {
  const cache = getWbTitlesCache();
  const byArticle = cache.imageByArticle[normalizeArticle(article)];
  if (byArticle) return byArticle;

  if (nmId !== undefined) {
    return cache.imageByNmId[String(nmId)] ?? null;
  }

  return null;
}

async function waitForRateLimit(): Promise<void> {
  const elapsed = Date.now() - lastRequestAt;
  if (elapsed < MIN_REQUEST_INTERVAL_MS) {
    await sleep(MIN_REQUEST_INTERVAL_MS - elapsed);
  }
}

function isRetryableWbContentError(error: unknown): boolean {
  if (!isAxiosError(error)) {
    return true;
  }

  const status = error.response?.status;
  return status === 429 || status === 500 || status === 502 || status === 503 || status === undefined;
}

function getRetryDelayMs(attempt: number, error: unknown): number {
  if (isAxiosError(error) && error.response?.status === 429) {
    const headers = error.response.headers;
    const retrySec = Number(headers['x-ratelimit-retry'] ?? headers['x-ratelimit-reset'] ?? 3);
    return Math.max(retrySec, 1) * 1000;
  }

  return Math.min(1000 * 2 ** attempt, 8000);
}

function formatWbContentError(error: unknown): string {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Ошибка WB Content API';
  }

  const status = error.response?.status;
  const apiMessage = (error.response?.data as WbContentApiErrorBody | undefined)?.errorText?.trim();

  if (status === 401) {
    return 'WB: неверный или просроченный API-токен';
  }
  if (status === 403) {
    return 'WB: у токена нет доступа к Content API (нужна категория «Контент»)';
  }
  if (status === 429) {
    return 'WB: превышен лимит запросов Content API';
  }
  if (status === 500 || status === 502 || status === 503) {
    return apiMessage
      ? `WB Content API временно недоступен: ${apiMessage}`
      : 'WB Content API временно недоступен. Попробуйте через минуту';
  }

  return apiMessage ? `WB Content API: ${apiMessage}` : `WB Content API: ${error.message}`;
}

async function fetchCardsPage(
  apiToken: string,
  pageCursor?: { updatedAt: string; nmID: number },
): Promise<WbCardsListResponse> {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt += 1) {
    await waitForRateLimit();

    try {
      lastRequestAt = Date.now();
      const response = await axios.post<WbCardsListResponse>(
        `${WB_CONTENT_API_BASE_URL}/content/v2/get/cards/list`,
        {
          settings: {
            sort: { ascending: true },
            filter: { withPhoto: -1 },
            cursor: {
              limit: PAGE_SIZE,
              ...(pageCursor ?? {}),
            },
          },
        },
        {
          headers: { Authorization: apiToken },
          timeout: 30_000,
        },
      );

      return response.data;
    } catch (error) {
      if (isRetryableWbContentError(error) && attempt < MAX_RETRIES - 1) {
        await sleep(getRetryDelayMs(attempt, error));
        continue;
      }
      throw new Error(formatWbContentError(error));
    }
  }

  throw new Error('WB Content API: превышен лимит запросов');
}

function getNextPageCursor(
  data: WbCardsListResponse,
  cards: WbCard[],
): { updatedAt: string; nmID: number } | null {
  if (data.cursor?.updatedAt && data.cursor.nmID !== undefined) {
    return { updatedAt: data.cursor.updatedAt, nmID: data.cursor.nmID };
  }

  const lastCard = cards[cards.length - 1];
  if (lastCard?.updatedAt && lastCard.nmID !== undefined) {
    return { updatedAt: lastCard.updatedAt, nmID: lastCard.nmID };
  }

  return null;
}

function addCardsToCache(cache: WbTitlesCacheFile, cards: WbCard[]): void {
  for (const card of cards) {
    const title = card.title?.trim();
    const imageUrl = pickCardImageUrl(card.photos);

    if (card.vendorCode) {
      const articleKey = normalizeArticle(card.vendorCode);
      if (title) {
        cache.byArticle[articleKey] = title;
      }
      if (imageUrl) {
        cache.imageByArticle[articleKey] = imageUrl;
      }
      if (card.nmID !== undefined) {
        const nmKey = String(card.nmID);
        cache.nmIdByArticle[articleKey] = nmKey;
        cache.articleByNmId[nmKey] = card.vendorCode.trim();
      }
    }

    if (card.nmID !== undefined) {
      const nmKey = String(card.nmID);
      if (title) {
        cache.byNmId[nmKey] = title;
      }
      if (imageUrl) {
        cache.imageByNmId[nmKey] = imageUrl;
      }

      if (card.imtID !== undefined) {
        const imtKey = String(card.imtID);
        cache.imtIdByNmId[nmKey] = imtKey;
        const existing = cache.nmIdsByImtId[imtKey] ?? [];
        if (!existing.includes(nmKey)) {
          cache.nmIdsByImtId[imtKey] = [...existing, nmKey];
        }
      }
    }
  }
}

export async function fetchWbVendorCodesOnSale(apiToken: string): Promise<Set<string>> {
  const vendorCodes = new Set<string>();
  let pageCursor: { updatedAt: string; nmID: number } | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const data = await fetchCardsPage(apiToken, pageCursor);
    const cards = data.cards ?? [];
    if (cards.length === 0) break;

    for (const card of cards) {
      const vendorCode = card.vendorCode?.trim();
      if (vendorCode) vendorCodes.add(vendorCode);
    }

    if (cards.length < PAGE_SIZE) break;

    const nextCursor = getNextPageCursor(data, cards);
    if (!nextCursor) break;

    pageCursor = nextCursor;
  }

  return vendorCodes;
}

export async function syncWbTitlesCache(
  apiToken: string,
  storeId: StoreId = 'ivf',
): Promise<WbTitlesCacheStatus> {
  const cache = emptyCache();
  let pageCursor: { updatedAt: string; nmID: number } | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const data = await fetchCardsPage(apiToken, pageCursor);
    const cards = data.cards ?? [];
    if (cards.length === 0) break;

    addCardsToCache(cache, cards);

    if (cards.length < PAGE_SIZE) break;

    const nextCursor = getNextPageCursor(data, cards);
    if (!nextCursor) break;

    pageCursor = nextCursor;
  }

  cache.updatedAt = new Date().toISOString();
  writeCacheToDisk(storeId, cache);

  return getWbTitlesCacheStatus(storeId);
}
