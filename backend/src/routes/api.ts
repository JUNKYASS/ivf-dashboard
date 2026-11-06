import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import { GALTEX_MATERIALS } from '../constants';
import { isStoreId, parseStoreId } from '../stores/registry';
import { storePaths } from '../stores/storePaths';
import { runGeneration } from '../services/generateService';

const upload = multer({ storage: multer.memoryStorage() });

const galtexFields = GALTEX_MATERIALS.map((m) => ({ name: m.key, maxCount: 1 }));
const otherFields = ['ad', 'tdl', 'logos', 'tt'].map((name) => ({ name, maxCount: 1 }));

const router = Router();

router.post(
  '/generate',
  upload.fields([...galtexFields, ...otherFields]),
  async (req, res, next) => {
    try {
      const storeId = parseStoreId(req.query.storeId) ?? 'ivf';
      const files = (req.files as Record<string, Express.Multer.File[]> | undefined) ?? {};
      const result = await runGeneration(files, storeId);
      res.json(result);
    } catch (error) {
      next(error);
    }
  },
);

router.get('/download/:storeId/:type', (req, res) => {
  const storeId = req.params.storeId;
  const type = req.params.type;
  if (!isStoreId(storeId) || (type !== 'ozon' && type !== 'wb')) {
    res.status(400).json({ error: 'Неверный путь скачивания' });
    return;
  }

  const paths = storePaths(storeId);
  const filePath = type === 'ozon' ? paths.ozonOutput : paths.wbOutput;
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Файл не найден' });
    return;
  }
  res.download(filePath, `${type}-stocks.xlsx`);
});

/** @deprecated */
router.get('/download/:type', (req, res) => {
  const type = req.params.type;
  if (type !== 'ozon' && type !== 'wb') {
    res.status(400).json({ error: 'Неверный тип файла' });
    return;
  }
  const paths = storePaths('ivf');
  const filePath = type === 'ozon' ? paths.ozonOutput : paths.wbOutput;
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Файл не найден' });
    return;
  }
  res.download(filePath, `${type}-stocks.xlsx`);
});

export default router;
