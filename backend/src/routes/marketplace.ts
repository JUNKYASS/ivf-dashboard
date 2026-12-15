import { Router } from 'express';
import multer from 'multer';
import { isStoreId, parseStoreId, STORES } from '../stores/registry';
import {
  getStoreCredentials,
  getStoreMarketplaceApiPublicConfig,
  updateStoreMarketplaceApiConfig,
} from '../services/marketplaceEnvService';
import { fetchAndProcessOrders } from '../services/ordersService';
import {
  getOzonProductCacheStatus,
  syncOzonProductCache,
} from '../services/ozonProductCacheService';
import {
  getYmProductCacheStatus,
  syncYmProductCache,
} from '../services/ymProductCacheService';
import {
  fetchOzonReviewRating,
  fetchWbReviewRating,
  getReviewsCacheStatus,
} from '../services/reviewsCacheService';
import { getWbTitlesCacheStatus, syncWbTitlesCache } from '../services/wbTitlesCacheService';
import { generateStickers, StickersError, type StickersStoreTarget } from '../services/stickersService';
import { parseStickersScope } from '../services/stickersShared';
import {
  getWarehouseStockStatus,
  saveWarehouseStock,
} from '../services/warehouseStockService';
import {
  assertMedianWatchMarketplace,
  listMedianWatch,
  MedianWatchStorageError,
  setMedianWatchActive,
  type MedianWatchMarketplace,
} from '../services/priceMedianWatchService';
import {
  enrichOzonRowsWithBoost,
  type PriceControlBoostRequestRow,
} from '../services/ozonPriceControlBoost';
import { analyzeOzonPrices } from '../services/priceControlService';
import { analyzeWbPrices } from '../services/wbPriceControlService';
import { analyzeYmPrices } from '../services/ymPriceControlService';
import { decodeUploadedFileName } from '../utils/uploadedFileName';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

async function medianWatchOfferIdsForResponse(
  storeId: Parameters<typeof listMedianWatch>[0],
  marketplace: MedianWatchMarketplace,
): Promise<string[]> {
  try {
    return await listMedianWatch(storeId, marketplace);
  } catch (error) {
    if (error instanceof MedianWatchStorageError) return [];
    throw error;
  }
}

function buildMarketplaceApiResponse() {
  const stores = {} as Record<
    string,
    ReturnType<typeof getStoreMarketplaceApiPublicConfig> & {
      wbTitlesCache: ReturnType<typeof getWbTitlesCacheStatus>;
      ozonProductCache: ReturnType<typeof getOzonProductCacheStatus>;
      ymProductCache: ReturnType<typeof getYmProductCacheStatus>;
    }
  >;

  for (const store of STORES) {
    stores[store.id] = {
      ...getStoreMarketplaceApiPublicConfig(store.id),
      wbTitlesCache: getWbTitlesCacheStatus(store.id),
      ozonProductCache: getOzonProductCacheStatus(store.id),
      ymProductCache: getYmProductCacheStatus(store.id),
    };
  }

  return {
    stores,
    reviewsCache: getReviewsCacheStatus(),
  };
}

router.get('/config/marketplace-api', (_req, res) => {
  res.json(buildMarketplaceApiResponse());
});

router.post('/config/stores/:storeId/marketplace-api', (req, res) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  const { ozonClientId, ozonApiKey, wbApiToken, ymApiToken, mpstatsToken } = req.body as {
    ozonClientId?: string;
    ozonApiKey?: string;
    wbApiToken?: string;
    ymApiToken?: string;
    mpstatsToken?: string;
  };

  try {
    updateStoreMarketplaceApiConfig(storeId, {
      ozonClientId,
      ozonApiKey,
      wbApiToken,
      ymApiToken,
      mpstatsToken,
    });
    res.json(buildMarketplaceApiResponse());
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сохранения API';
    res.status(400).json({ error: message });
  }
});

/** @deprecated */
router.post('/config/marketplace-api', (req, res) => {
  const { ozonClientId, ozonApiKey, wbApiToken, ymApiToken, mpstatsToken } = req.body as {
    ozonClientId?: string;
    ozonApiKey?: string;
    wbApiToken?: string;
    ymApiToken?: string;
    mpstatsToken?: string;
  };

  updateStoreMarketplaceApiConfig('ivf', {
    ozonClientId,
    ozonApiKey,
    wbApiToken,
    ymApiToken,
    mpstatsToken,
  });
  res.json(buildMarketplaceApiResponse());
});

router.post('/marketplace/stores/:storeId/wb-titles/sync', async (req, res, next) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  try {
    const credentials = getStoreCredentials(storeId);
    if (!credentials.wbApiToken) {
      res.status(400).json({ error: 'Не настроен WB API token' });
      return;
    }

    const status = await syncWbTitlesCache(credentials.wbApiToken, storeId);
    res.json(status);
  } catch (error) {
    next(error);
  }
});

/** @deprecated */
router.post('/marketplace/wb-titles/sync', async (_req, res, next) => {
  try {
    const credentials = getStoreCredentials('ivf');
    if (!credentials.wbApiToken) {
      res.status(400).json({ error: 'Не настроен WB_API_TOKEN' });
      return;
    }
    const status = await syncWbTitlesCache(credentials.wbApiToken, 'ivf');
    res.json(status);
  } catch (error) {
    next(error);
  }
});

router.post('/marketplace/stores/:storeId/ozon-products/sync', async (req, res, next) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  try {
    const credentials = getStoreCredentials(storeId);
    if (!credentials.ozonClientId || !credentials.ozonApiKey) {
      res.status(400).json({ error: 'Не настроены Ozon API ключи' });
      return;
    }

    const status = await syncOzonProductCache(
      credentials.ozonClientId,
      credentials.ozonApiKey,
      storeId,
    );
    res.json(status);
  } catch (error) {
    next(error);
  }
});

/** @deprecated */
router.post('/marketplace/ozon-products/sync', async (_req, res, next) => {
  try {
    const credentials = getStoreCredentials('ivf');
    if (!credentials.ozonClientId || !credentials.ozonApiKey) {
      res.status(400).json({ error: 'Не настроены OZON_CLIENT_ID / OZON_API_KEY' });
      return;
    }
    const status = await syncOzonProductCache(
      credentials.ozonClientId,
      credentials.ozonApiKey,
      'ivf',
    );
    res.json(status);
  } catch (error) {
    next(error);
  }
});

router.post('/marketplace/stores/:storeId/ym-products/sync', async (req, res, next) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  try {
    const credentials = getStoreCredentials(storeId);
    if (!credentials.ymApiToken) {
      res.status(400).json({ error: 'Не настроен YM API token' });
      return;
    }

    const status = await syncYmProductCache(credentials.ymApiToken, storeId);
    res.json(status);
  } catch (error) {
    next(error);
  }
});

/** @deprecated */
router.post('/marketplace/ym-products/sync', async (_req, res, next) => {
  try {
    const credentials = getStoreCredentials('ivf');
    if (!credentials.ymApiToken) {
      res.status(400).json({ error: 'Не настроен YM_API_TOKEN' });
      return;
    }
    const status = await syncYmProductCache(credentials.ymApiToken, 'ivf');
    res.json(status);
  } catch (error) {
    next(error);
  }
});

router.post('/marketplace/stores/:storeId/price-control', upload.single('file'), async (req, res, next) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  const marketplace = (req.body as { marketplace?: unknown } | undefined)?.marketplace;

  try {
    if (marketplace === 'ozon') {
      const credentials = getStoreCredentials(storeId);
      if (!credentials.ozonClientId || !credentials.ozonApiKey) {
        res.status(400).json({ error: 'Не настроены Ozon API ключи' });
        return;
      }
      const result = await analyzeOzonPrices(storeId, credentials.ozonClientId, credentials.ozonApiKey);
      const medianWatchOfferIds = await medianWatchOfferIdsForResponse(storeId, 'ozon');
      res.json({ ...result, medianWatchOfferIds });
      return;
    }

    if (marketplace === 'wb') {
      if (!req.file?.buffer) {
        res.status(400).json({ error: 'Загрузите Excel с минимальными ценами' });
        return;
      }
      const credentials = getStoreCredentials(storeId);
      if (!credentials.wbApiToken) {
        res.status(400).json({ error: 'Не настроен WB_API_TOKEN' });
        return;
      }
      const result = await analyzeWbPrices(storeId, req.file.buffer, credentials.wbApiToken);
      const medianWatchOfferIds = await medianWatchOfferIdsForResponse(storeId, 'wb');
      res.json({ ...result, medianWatchOfferIds });
      return;
    }

    if (marketplace === 'ym') {
      const credentials = getStoreCredentials(storeId);
      if (!credentials.ymApiToken) {
        res.status(400).json({ error: 'Не настроен YM API токен для этого кабинета' });
        return;
      }
      const result = await analyzeYmPrices(storeId, credentials.ymApiToken);
      const medianWatchOfferIds = await medianWatchOfferIdsForResponse(storeId, 'ym');
      res.json({ ...result, medianWatchOfferIds });
      return;
    }

    res.status(400).json({ error: 'Контроль цен пока доступен только для Ozon, Wildberries и Яндекс Маркета' });
  } catch (error) {
    next(error);
  }
});

router.post('/marketplace/stores/:storeId/price-control/boost', async (req, res, next) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  const body = req.body as { rows?: unknown };
  if (!Array.isArray(body.rows) || body.rows.length === 0) {
    res.status(400).json({ error: 'Сначала выполните анализ цен' });
    return;
  }

  try {
    const credentials = getStoreCredentials(storeId);
    if (!credentials.ozonClientId || !credentials.ozonApiKey) {
      res.status(400).json({ error: 'Не настроены Ozon API ключи' });
      return;
    }

    const rows = body.rows as PriceControlBoostRequestRow[];
    const invalid = rows.some(
      (row) =>
        typeof row?.offerId !== 'string'
        || !row.offerId.trim()
        || typeof row?.productId !== 'number'
        || !Number.isFinite(row.productId),
    );
    if (invalid) {
      res.status(400).json({ error: 'Некорректный список товаров для буста' });
      return;
    }

    const enriched = await enrichOzonRowsWithBoost(
      credentials.ozonClientId,
      credentials.ozonApiKey,
      rows,
    );
    res.json({
      patches: enriched.patches,
      boostStatus: enriched.boostStatus,
      boostError: enriched.boostError,
      boostFetchedAt: enriched.boostFetchedAt,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/marketplace/stores/:storeId/price-median-watch', async (req, res, next) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  const marketplaceRaw = typeof req.query.marketplace === 'string' ? req.query.marketplace : '';
  try {
    const marketplace = assertMedianWatchMarketplace(marketplaceRaw);
    const offerIds = await listMedianWatch(storeId, marketplace);
    res.json({ offerIds });
  } catch (error) {
    if (error instanceof MedianWatchStorageError) {
      res.status(error.message.includes('DATABASE') ? 503 : 400).json({ error: error.message });
      return;
    }
    next(error);
  }
});

router.put('/marketplace/stores/:storeId/price-median-watch', async (req, res, next) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  const { marketplace: marketplaceRaw, offerId, active } = req.body as {
    marketplace?: unknown;
    offerId?: unknown;
    active?: unknown;
  };

  try {
    const marketplace = assertMedianWatchMarketplace(
      typeof marketplaceRaw === 'string' ? marketplaceRaw : '',
    );
    if (typeof offerId !== 'string') {
      res.status(400).json({ error: 'Нужен offerId' });
      return;
    }
    if (typeof active !== 'boolean') {
      res.status(400).json({ error: 'Нужен active: boolean' });
      return;
    }
    const offerIds = await setMedianWatchActive(storeId, marketplace, offerId, active);
    res.json({ offerIds });
  } catch (error) {
    if (error instanceof MedianWatchStorageError) {
      res.status(error.message.includes('DATABASE') ? 503 : 400).json({ error: error.message });
      return;
    }
    next(error);
  }
});

router.get('/marketplace/reviews/status', (_req, res) => {
  res.json(getReviewsCacheStatus());
});

router.get('/marketplace/reviews/rating', async (req, res) => {
  const marketplace = req.query.marketplace;
  const article = typeof req.query.article === 'string' ? req.query.article : '';

  if (marketplace === 'wb') {
    try {
      const credentials = getStoreCredentials('ivf');
      const result = await fetchWbReviewRating(article, credentials.mpstatsToken);
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ошибка проверки отзывов WB';
      res.status(400).json({ error: message });
    }
    return;
  }

  if (marketplace === 'ozon') {
    try {
      const credentials = getStoreCredentials('ivf');
      const result = await fetchOzonReviewRating(
        article,
        credentials.mpstatsToken,
        credentials.ozonClientId,
        credentials.ozonApiKey,
      );
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ошибка проверки отзывов Ozon';
      res.status(400).json({ error: message });
    }
    return;
  }

  res.status(400).json({ error: 'Укажите marketplace=wb или marketplace=ozon' });
});

router.get('/marketplace/warehouse-stock', (_req, res) => {
  res.json(getWarehouseStockStatus());
});

router.post('/marketplace/warehouse-stock', upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Файл не передан' });
    return;
  }

  try {
    const result = saveWarehouseStock(
      req.file.buffer,
      decodeUploadedFileName(req.file.originalname),
    );
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка обработки файла остатков';
    res.status(400).json({ error: message });
  }
});

router.post('/marketplace/orders/fetch', async (_req, res, next) => {
  try {
    const result = await fetchAndProcessOrders();
    res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message.includes('Mapping')) {
      res.status(400).json({ error: error.message });
      return;
    }
    next(error);
  }
});

function parseStickersStoreTarget(value: unknown): StickersStoreTarget {
  if (value === 'all') return 'all';
  const storeId = parseStoreId(value);
  return storeId ?? 'ivf';
}

router.post('/marketplace/stickers/:marketplace', async (req, res, next) => {
  const marketplace = req.params.marketplace;
  if (marketplace !== 'ozon' && marketplace !== 'wb' && marketplace !== 'ym') {
    res.status(400).json({ error: 'Неизвестный маркетплейс' });
    return;
  }

  try {
    const scope = parseStickersScope(req.query.scope);
    const storeId = parseStickersStoreTarget(req.query.storeId);
    const result = await generateStickers(marketplace, { scope, storeId });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${marketplace}-labels.pdf"`);
    res.setHeader('X-Stickers-Count', String(result.count));
    res.setHeader('X-Stickers-Skipped', result.skipped.join(','));
    res.send(Buffer.from(result.pdfBytes));
  } catch (error) {
    if (error instanceof StickersError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    next(error);
  }
});

export default router;
