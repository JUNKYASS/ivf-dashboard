import { Router } from 'express';
import multer from 'multer';
import { isDatabaseConfigured } from '../db/pool';
import { isChannelId } from '../services/stockSync/channels';
import { addArticles, recountArticle, recountExcel } from '../services/stockSync/stockRecountService';
import {
  deleteItem,
  saveChannelWarehouse,
  setChannelEnabled,
  StockStorageError,
  updateSyncSettings,
} from '../services/stockSync/stockRepository';
import { setItemBuffer } from '../services/stockSync/stockLedgerService';
import { nudgeStockSync, rescheduleStockSync, stockSyncRuntime } from '../services/stockSync/stockScheduler';
import { refreshChannelRefs, suggestCatalogArticles } from '../services/stockSync/stockSyncEngine';
import { getStockJournal, getStockOverview, getStockSettingsView } from '../services/stockSync/stockOverviewService';
import { createAdapter } from '../services/stockSync/adapters/createAdapter';

const upload = multer({ storage: multer.memoryStorage() });
const router = Router();

function originOf(req: { protocol: string; get(name: string): string | undefined }): string {
  const proto = req.get('x-forwarded-proto') ?? req.protocol;
  const host = req.get('x-forwarded-host') ?? req.get('host') ?? 'localhost';
  return `${proto}://${host}`;
}

function requireDb(res: { status(code: number): { json(body: unknown): void } }): boolean {
  if (isDatabaseConfigured()) return true;
  res.status(503).json({ error: 'База данных не настроена (DATABASE_URL)' });
  return false;
}

function handleError(error: unknown, res: { status(code: number): { json(body: unknown): void } }, next: (err: unknown) => void) {
  if (error instanceof StockStorageError) {
    res.status(400).json({ error: error.message });
    return;
  }
  next(error);
}

router.use((req, res, next) => {
  if (!requireDb(res)) return;
  next();
});

router.get('/stock-sync', async (_req, res, next) => {
  try {
    res.json(await getStockOverview());
  } catch (error) {
    handleError(error, res, next);
  }
});

router.get('/stock-sync/journal', async (_req, res, next) => {
  try {
    res.json(await getStockJournal());
  } catch (error) {
    handleError(error, res, next);
  }
});

router.post('/stock-sync/items', async (req, res, next) => {
  try {
    const article = String(req.body?.article ?? '').trim();
    const onHand = req.body?.onHand;
    if (onHand === undefined || onHand === null || onHand === '') {
      const added = await addArticles([article]);
      res.json({ article: added[0] ?? article });
      return;
    }
    const result = await recountArticle(article, Number(onHand), 'set');
    const nudge = nudgeStockSync('count');
    res.json({ ...result, ...nudge });
  } catch (error) {
    handleError(error, res, next);
  }
});

router.patch('/stock-sync/items/:article', async (req, res, next) => {
  try {
    const article = decodeURIComponent(req.params.article);
    if (req.body?.buffer !== undefined) {
      const buffer = req.body.buffer === null || req.body.buffer === '' ? null : Number(req.body.buffer);
      await setItemBuffer(article, buffer);
    }
    if (req.body?.onHand !== undefined) {
      const result = await recountArticle(article, Number(req.body.onHand), 'set');
      const nudge = nudgeStockSync('count');
      res.json({ ...result, ...nudge });
      return;
    }
    res.json({ article });
  } catch (error) {
    handleError(error, res, next);
  }
});

router.delete('/stock-sync/items/:article', async (req, res, next) => {
  try {
    await deleteItem(decodeURIComponent(req.params.article));
    res.json({ ok: true });
  } catch (error) {
    handleError(error, res, next);
  }
});

router.post('/stock-sync/items/:article/channels/:channelId', async (req, res, next) => {
  try {
    const channelId = req.params.channelId;
    if (!isChannelId(channelId)) {
      res.status(400).json({ error: 'Неизвестная витрина' });
      return;
    }
    await setChannelEnabled(decodeURIComponent(req.params.article), channelId, Boolean(req.body?.enabled));
    res.json({ ok: true });
  } catch (error) {
    handleError(error, res, next);
  }
});

router.post('/stock-sync/excel', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Нужен файл Excel' });
      return;
    }
    const result = await recountExcel(req.file.buffer);
    const nudge = nudgeStockSync('count');
    res.json({ ...result, ...nudge });
  } catch (error) {
    handleError(error, res, next);
  }
});

router.get('/stock-sync/catalog', async (_req, res, next) => {
  try {
    res.json({ articles: await suggestCatalogArticles() });
  } catch (error) {
    handleError(error, res, next);
  }
});

router.post('/stock-sync/catalog', async (req, res, next) => {
  try {
    const articles = Array.isArray(req.body?.articles) ? req.body.articles.map(String) : [];
    res.json({ added: await addArticles(articles) });
  } catch (error) {
    handleError(error, res, next);
  }
});

router.post('/stock-sync/refs', async (_req, res, next) => {
  try {
    await refreshChannelRefs(true);
    res.json(await getStockOverview());
  } catch (error) {
    handleError(error, res, next);
  }
});

router.post('/stock-sync/run', (_req, res) => {
  const nudge = nudgeStockSync('manual');
  res.json({ ...nudge, runtime: stockSyncRuntime() });
});

router.get('/stock-sync/settings', async (req, res, next) => {
  try {
    res.json(await getStockSettingsView(originOf(req)));
  } catch (error) {
    handleError(error, res, next);
  }
});

router.patch('/stock-sync/settings', async (req, res, next) => {
  try {
    await updateSyncSettings({
      autoEnabled: req.body?.autoEnabled,
      intervalMin: req.body?.intervalMin === undefined ? undefined : Number(req.body.intervalMin),
      defaultBuffer: req.body?.defaultBuffer === undefined ? undefined : Number(req.body.defaultBuffer),
      publishEnabled: req.body?.publishEnabled,
      rotateSecret: Boolean(req.body?.rotateSecret),
    });
    await rescheduleStockSync();
    res.json(await getStockSettingsView(originOf(req)));
  } catch (error) {
    handleError(error, res, next);
  }
});

router.put('/stock-sync/warehouses/:channelId', async (req, res, next) => {
  try {
    const channelId = req.params.channelId;
    if (!isChannelId(channelId)) {
      res.status(400).json({ error: 'Неизвестная витрина' });
      return;
    }
    const warehouseId = req.body?.warehouseId ? String(req.body.warehouseId) : null;
    let warehouseName = req.body?.warehouseName ? String(req.body.warehouseName) : null;
    if (warehouseId && !warehouseName) {
      const adapter = createAdapter(channelId);
      const options = adapter.configured ? await adapter.listWarehouses() : [];
      warehouseName = options.find((row) => row.id === warehouseId)?.name ?? warehouseId;
    }
    await saveChannelWarehouse(channelId, warehouseId, warehouseName);
    res.json(await getStockSettingsView(originOf(req)));
  } catch (error) {
    handleError(error, res, next);
  }
});

export default router;
