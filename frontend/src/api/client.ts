import type {
  AppConfig,
  GenerateResponse,
  MarketplaceApiPublicConfig,
  OrdersFetchResponse,
  OzonProductCacheStatus,
  PriceControlBoostRequestRow,
  PriceControlBoostResponse,
  PriceControlResponse,
  PriceControlRow,
  PriceMedianWatchResponse,
  StoreId,
  YmProductCacheStatus,
  ReviewRatingLookupResult,
  ReviewsCacheStatus,
  WarehouseStockStatus,
  WarehouseStockUploadResponse,
  WbTitlesCacheStatus,
  StockSyncJournal,
  StockSyncOverview,
  StockSyncSettingsView,
  StockChannelId,
  PricesFamilyInputs,
  PricesFamilyPatch,
  PricesMarketplace,
  PricesSnapshot,
  PricesTaxProfile,
} from '../types';

async function request<T>(url: string, options?: RequestInit, timeoutMs?: number): Promise<T> {
  const controller = timeoutMs ? new AbortController() : null;
  const timer = timeoutMs ? window.setTimeout(() => controller?.abort(), timeoutMs) : null;
  try {
    const response = await fetch(url, { ...options, signal: controller?.signal ?? options?.signal });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error((body as { error?: string }).error ?? `HTTP ${response.status}`);
    }
    return response.json() as Promise<T>;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Превышено время ожидания анализа');
    }
    throw error;
  } finally {
    if (timer != null) window.clearTimeout(timer);
  }
}

export const api = {
  getConfig: () => request<AppConfig>('/api/config'),

  uploadMapping: (storeId: StoreId, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<AppConfig>(`/api/config/stores/${storeId}/mapping`, { method: 'POST', body: form });
  },

  downloadMappingUrl: (storeId: StoreId) => `/api/config/stores/${storeId}/mapping`,

  saveTexdesignUrl: (url: string) =>
    request<AppConfig>('/api/config/texdesign-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    }),

  saveTexdesignEnabled: (enabled: boolean) =>
    request<AppConfig>('/api/config/texdesign-enabled', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    }),

  saveWarehouseStockEnabled: (enabled: boolean) =>
    request<AppConfig>('/api/config/warehouse-stock-enabled', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    }),

  saveThreshold: (storeId: StoreId, key: string, threshold: number, remain: number) =>
    request<AppConfig>(`/api/config/stores/${storeId}/thresholds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, threshold, remain }),
    }),

  generate: (storeId: StoreId, formData: FormData) =>
    request<GenerateResponse>(`/api/generate?storeId=${storeId}`, { method: 'POST', body: formData }),

  downloadUrl: (storeId: StoreId, type: 'ozon' | 'wb') => `/api/download/${storeId}/${type}`,

  getMarketplaceApiConfig: () => request<MarketplaceApiPublicConfig>('/api/config/marketplace-api'),

  saveMarketplaceApiConfig: (
    storeId: StoreId,
    payload: {
      ozonClientId?: string;
      ozonApiKey?: string;
      wbApiToken?: string;
      ymApiToken?: string;
      mpstatsToken?: string;
    },
  ) =>
    request<MarketplaceApiPublicConfig>(`/api/config/stores/${storeId}/marketplace-api`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  fetchOrders: () =>
    request<OrdersFetchResponse>('/api/marketplace/orders/fetch', {
      method: 'POST',
    }),

  getWarehouseStockStatus: () =>
    request<WarehouseStockStatus>('/api/marketplace/warehouse-stock'),

  uploadWarehouseStock: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<WarehouseStockUploadResponse>('/api/marketplace/warehouse-stock', {
      method: 'POST',
      body: form,
    });
  },

  syncWbTitlesCache: (storeId: StoreId) =>
    request<WbTitlesCacheStatus>(`/api/marketplace/stores/${storeId}/wb-titles/sync`, {
      method: 'POST',
    }),

  syncOzonProductCache: (storeId: StoreId) =>
    request<OzonProductCacheStatus>(`/api/marketplace/stores/${storeId}/ozon-products/sync`, {
      method: 'POST',
    }),

  syncYmProductCache: (storeId: StoreId) =>
    request<YmProductCacheStatus>(`/api/marketplace/stores/${storeId}/ym-products/sync`, {
      method: 'POST',
    }),

  getPriceMedianWatch: (storeId: StoreId, marketplace: 'ozon' | 'wb' | 'ym') =>
    request<PriceMedianWatchResponse>(
      `/api/marketplace/stores/${storeId}/price-median-watch?${new URLSearchParams({ marketplace }).toString()}`,
    ),

  setPriceMedianWatch: (storeId: StoreId, marketplace: 'ozon' | 'wb' | 'ym', offerId: string, active: boolean) =>
    request<PriceMedianWatchResponse>(`/api/marketplace/stores/${storeId}/price-median-watch`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ marketplace, offerId, active }),
    }),

  fetchOzonPriceBoost,

  analyzePrices: (storeId: StoreId, marketplace: 'ozon' | 'wb' | 'ym' = 'ozon', file?: File) => {
    if (marketplace === 'wb') {
      const form = new FormData();
      form.append('marketplace', 'wb');
      if (file) form.append('file', file);
      return request<PriceControlResponse>(`/api/marketplace/stores/${storeId}/price-control`, {
        method: 'POST',
        body: form,
      });
    }
    return request<PriceControlResponse>(`/api/marketplace/stores/${storeId}/price-control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ marketplace }),
    });
  },

  getReviewsCacheStatus: () => request<ReviewsCacheStatus>('/api/marketplace/reviews/status'),

  lookupReviewRating: (marketplace: 'wb' | 'ozon', article: string) => {
    const params = new URLSearchParams({ marketplace, article });
    return request<ReviewRatingLookupResult>(`/api/marketplace/reviews/rating?${params.toString()}`);
  },

  generateStickers: async (
    marketplace: 'ozon' | 'wb' | 'ym',
    options: { scope?: 'all' | 'unprinted'; storeId?: StoreId | 'all' } = {},
  ) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 180_000);
    const scope = options.scope ?? 'all';
    const params = new URLSearchParams();
    if (scope === 'unprinted') params.set('scope', 'unprinted');
    if (options.storeId) params.set('storeId', options.storeId);
    const query = params.toString() ? `?${params.toString()}` : '';

    try {
      const response = await fetch(`/api/marketplace/stickers/${marketplace}${query}`, {
        method: 'POST',
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? `HTTP ${response.status}`);
      }

      const blob = await response.blob();
      const count = Number(response.headers.get('X-Stickers-Count') ?? '0');
      const skippedRaw = response.headers.get('X-Stickers-Skipped') ?? '';
      const skipped = skippedRaw ? skippedRaw.split(',').filter(Boolean) : [];
      const objectUrl = URL.createObjectURL(blob);
      triggerDownload(
        objectUrl,
        buildStickersFilename(marketplace, scope, options.storeId ?? 'ivf'),
      );
      URL.revokeObjectURL(objectUrl);
      return { count, skipped };
    } finally {
      window.clearTimeout(timer);
    }
  },

  getPrices: (storeId: StoreId, marketplace: PricesMarketplace) =>
    request<PricesSnapshot>(`/api/prices/${storeId}/${marketplace}`),

  patchPricesFamily: (
    storeId: StoreId,
    marketplace: PricesMarketplace,
    familyKey: string,
    patch: PricesFamilyPatch,
  ) =>
    request<PricesSnapshot>(`/api/prices/${storeId}/${marketplace}/families/${encodeURIComponent(familyKey)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),

  patchPricesTax: (storeId: StoreId, marketplace: PricesMarketplace, patch: Partial<PricesTaxProfile>) =>
    request<PricesSnapshot>(`/api/prices/${storeId}/${marketplace}/tax`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),

  addPricesFamily: (storeId: StoreId, marketplace: PricesMarketplace, familyKey: string) =>
    request<PricesSnapshot>(`/api/prices/${storeId}/${marketplace}/families`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ familyKey }),
    }),

  analyzePricesPeriod: (
    storeId: StoreId,
    marketplace: PricesMarketplace,
    from: string,
    to: string,
    familyKey?: string,
  ) =>
    request<PricesSnapshot>(
      `/api/prices/${storeId}/${marketplace}/analyze`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(familyKey ? { from, to, familyKey } : { from, to }),
      },
      120_000,
    ),

  refreshPricesFamilyInput: (
    storeId: StoreId,
    marketplace: PricesMarketplace,
    familyKey: string,
    from: string,
    to: string,
    field: keyof PricesFamilyInputs,
  ) =>
    request<PricesSnapshot>(
      `/api/prices/${storeId}/${marketplace}/families/${encodeURIComponent(familyKey)}/refresh-input`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to, field }),
      },
      120_000,
    ),
};

export const stockSyncApi = {
  overview: () => request<StockSyncOverview>('/api/stock-sync'),
  journal: () => request<StockSyncJournal>('/api/stock-sync/journal'),
  addItem: (article: string, onHand?: number) =>
    request<{ article: string; scheduledInMs?: number }>('/api/stock-sync/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(onHand === undefined ? { article } : { article, onHand }),
    }),
  patchItem: (article: string, patch: { onHand?: number; buffer?: number | null }) =>
    request<{ article: string; scheduledInMs?: number }>(`/api/stock-sync/items/${encodeURIComponent(article)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),
  deleteItem: (article: string) =>
    request<{ ok: true }>(`/api/stock-sync/items/${encodeURIComponent(article)}`, { method: 'DELETE' }),
  setChannel: (article: string, channelId: StockChannelId, enabled: boolean) =>
    request<{ ok: true }>(
      `/api/stock-sync/items/${encodeURIComponent(article)}/channels/${encodeURIComponent(channelId)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      },
    ),
  uploadExcel: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ updated: number; created: number; articles: string[]; scheduledInMs: number }>(
      '/api/stock-sync/excel',
      { method: 'POST', body: form },
    );
  },
  catalog: () => request<{ articles: string[] }>('/api/stock-sync/catalog'),
  addCatalog: (articles: string[]) =>
    request<{ added: string[] }>('/api/stock-sync/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ articles }),
    }),
  refreshRefs: () => request<StockSyncOverview>('/api/stock-sync/refs', { method: 'POST' }),
  run: () => request<{ scheduledInMs: number }>('/api/stock-sync/run', { method: 'POST' }),
  settings: () => request<StockSyncSettingsView>('/api/stock-sync/settings'),
  saveSettings: (patch: {
    autoEnabled?: boolean;
    intervalMin?: number;
    defaultBuffer?: number;
    publishEnabled?: boolean;
    rotateSecret?: boolean;
  }) =>
    request<StockSyncSettingsView>('/api/stock-sync/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),
  saveWarehouse: (channelId: StockChannelId, warehouseId: string) =>
    request<StockSyncSettingsView>(`/api/stock-sync/warehouses/${encodeURIComponent(channelId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ warehouseId }),
    }),
};

export function fetchOzonPriceBoost(storeId: StoreId, rows: PriceControlBoostRequestRow[]) {
  return request<PriceControlBoostResponse>(`/api/marketplace/stores/${storeId}/price-control/boost`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows }),
  });
}

export function buildStickersFilename(
  marketplace: 'ozon' | 'wb' | 'ym',
  scope: 'all' | 'unprinted' = 'all',
  storeId: StoreId | 'all' = 'ivf',
): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
  const scopePart = scope === 'unprinted' ? '-unprinted' : '';
  const storePart = storeId === 'all' ? '-all-stores' : `-${storeId}`;
  return `${marketplace}-labels${storePart}${scopePart}-${stamp}.pdf`;
}

export function triggerDownload(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
