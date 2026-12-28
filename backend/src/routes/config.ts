import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { isStoreId } from '../stores/registry';
import { sharedMappingPath, removeRedundantTkMappingFile } from '../stores/sharedMapping';
import {
  getPublicAppConfig,
  readSettings,
  updateStoreMappingMeta,
  updateStoreThreshold,
  updateTexdesignUrl,
  updateTexdesignEnabled,
  updateWarehouseStockEnabled,
} from '../services/configService';
import { decodeUploadedFileName } from '../utils/uploadedFileName';

const upload = multer({ storage: multer.memoryStorage() });

const router = Router();

router.get('/config', (_req, res) => {
  res.json(getPublicAppConfig());
});

router.get('/config/stores/:storeId/mapping', (req, res) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  const mappingPath = sharedMappingPath();
  if (!fs.existsSync(mappingPath)) {
    res.status(404).json({ error: 'Файл не найден' });
    return;
  }

  const settings = readSettings();
  const originalFileName =
    settings.stores.ivf.mappingFile?.originalFileName ?? 'mapping.xlsx';
  res.download(mappingPath, originalFileName);
});

router.post('/config/stores/:storeId/mapping', upload.single('file'), (req, res) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }
  if (storeId === 'tk') {
    res.status(400).json({
      error: 'Для ТК отдельный mapping не используется — загрузите файл в кабинете IVF',
    });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'Файл не передан' });
    return;
  }

  const mappingPath = sharedMappingPath();
  fs.mkdirSync(path.dirname(mappingPath), { recursive: true });
  fs.writeFileSync(mappingPath, req.file.buffer);
  removeRedundantTkMappingFile();
  updateStoreMappingMeta('ivf', decodeUploadedFileName(req.file.originalname));
  res.json(getPublicAppConfig());
});

/** @deprecated legacy upload, always IVF */
router.post('/config/mapping', upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Файл не передан' });
    return;
  }
  const mappingPath = sharedMappingPath();
  fs.mkdirSync(path.dirname(mappingPath), { recursive: true });
  fs.writeFileSync(mappingPath, req.file.buffer);
  removeRedundantTkMappingFile();
  updateStoreMappingMeta('ivf', decodeUploadedFileName(req.file.originalname));
  res.json(getPublicAppConfig());
});

router.post('/config/texdesign-url', (req, res) => {
  const { url } = req.body as { url?: string };
  if (!url || typeof url !== 'string') {
    res.status(400).json({ error: 'URL обязателен' });
    return;
  }
  updateTexdesignUrl(url.trim());
  res.json(getPublicAppConfig());
});

router.post('/config/texdesign-enabled', (req, res) => {
  const { enabled } = req.body as { enabled?: boolean };
  if (typeof enabled !== 'boolean') {
    res.status(400).json({ error: 'enabled обязателен' });
    return;
  }
  updateTexdesignEnabled(enabled);
  res.json(getPublicAppConfig());
});

router.post('/config/warehouse-stock-enabled', (req, res) => {
  const { enabled } = req.body as { enabled?: boolean };
  if (typeof enabled !== 'boolean') {
    res.status(400).json({ error: 'enabled обязателен' });
    return;
  }
  updateWarehouseStockEnabled(enabled);
  res.json(getPublicAppConfig());
});

router.post('/config/stores/:storeId/thresholds', (req, res) => {
  const storeId = String(req.params.storeId);
  if (!isStoreId(storeId)) {
    res.status(400).json({ error: 'Неизвестный кабинет' });
    return;
  }

  const { key, threshold, remain } = req.body as {
    key?: string;
    threshold?: number;
    remain?: number;
  };

  if (!key || threshold === undefined || remain === undefined) {
    res.status(400).json({ error: 'key, threshold и remain обязательны' });
    return;
  }

  if (Number.isNaN(Number(threshold)) || Number.isNaN(Number(remain))) {
    res.status(400).json({ error: 'threshold и remain должны быть числами' });
    return;
  }

  updateStoreThreshold(storeId, key, { threshold: Number(threshold), remain: Number(remain) });
  res.json(getPublicAppConfig());
});

/** @deprecated */
router.post('/config/thresholds', (req, res) => {
  const { key, threshold, remain } = req.body as {
    key?: string;
    threshold?: number;
    remain?: number;
  };

  if (!key || threshold === undefined || remain === undefined) {
    res.status(400).json({ error: 'key, threshold и remain обязательны' });
    return;
  }

  updateStoreThreshold('ivf', key, { threshold: Number(threshold), remain: Number(remain) });
  res.json(getPublicAppConfig());
});

export default router;
