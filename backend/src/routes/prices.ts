import { Router } from 'express';
import { isDatabaseConfigured } from '../db/pool';
import {
  addPricesFamily,
  analyzePrices,
  getPricesSnapshot,
  parsePricesMarketplace,
  parseStoreParam,
  patchPricesFamily,
  patchPricesTax,
  refreshPricesFamilyInput,
} from '../services/prices/pricesService';
import { PricesStorageError } from '../services/prices/pricesRepository';

const router = Router();

function requireDb(res: { status(code: number): { json(body: unknown): void } }): boolean {
  if (isDatabaseConfigured()) return true;
  res.status(503).json({ error: 'База данных не настроена (DATABASE_URL)' });
  return false;
}

function handleError(
  error: unknown,
  res: { status(code: number): { json(body: unknown): void } },
  next: (err: unknown) => void,
) {
  if (error instanceof PricesStorageError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  next(error);
}

router.use((req, res, next) => {
  if (!requireDb(res)) return;
  next();
});

router.get('/prices/:storeId/:marketplace', async (req, res, next) => {
  try {
    const storeId = parseStoreParam(req.params.storeId);
    const marketplace = parsePricesMarketplace(req.params.marketplace);
    res.json(await getPricesSnapshot(storeId, marketplace));
  } catch (error) {
    handleError(error, res, next);
  }
});

router.patch('/prices/:storeId/:marketplace/families/:familyKey', async (req, res, next) => {
  try {
    const storeId = parseStoreParam(req.params.storeId);
    const marketplace = parsePricesMarketplace(req.params.marketplace);
    res.json(await patchPricesFamily(storeId, marketplace, req.params.familyKey, req.body));
  } catch (error) {
    handleError(error, res, next);
  }
});

router.patch('/prices/:storeId/:marketplace/tax', async (req, res, next) => {
  try {
    const storeId = parseStoreParam(req.params.storeId);
    const marketplace = parsePricesMarketplace(req.params.marketplace);
    res.json(await patchPricesTax(storeId, marketplace, req.body));
  } catch (error) {
    handleError(error, res, next);
  }
});

router.post('/prices/:storeId/:marketplace/families', async (req, res, next) => {
  try {
    const storeId = parseStoreParam(req.params.storeId);
    const marketplace = parsePricesMarketplace(req.params.marketplace);
    res.json(await addPricesFamily(storeId, marketplace, req.body));
  } catch (error) {
    handleError(error, res, next);
  }
});

router.post('/prices/:storeId/:marketplace/families/:familyKey/refresh-input', async (req, res, next) => {
  try {
    const storeId = parseStoreParam(req.params.storeId);
    const marketplace = parsePricesMarketplace(req.params.marketplace);
    res.json(await refreshPricesFamilyInput(storeId, marketplace, req.params.familyKey, req.body));
  } catch (error) {
    handleError(error, res, next);
  }
});

router.post('/prices/:storeId/:marketplace/analyze', async (req, res, next) => {
  try {
    const storeId = parseStoreParam(req.params.storeId);
    const marketplace = parsePricesMarketplace(req.params.marketplace);
    res.json(await analyzePrices(storeId, marketplace, req.body));
  } catch (error) {
    handleError(error, res, next);
  }
});

export default router;
