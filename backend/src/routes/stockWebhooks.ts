import crypto from 'crypto';
import { Router } from 'express';
import { isDatabaseConfigured } from '../db/pool';
import { getSyncSettings } from '../services/stockSync/stockRepository';
import { nudgeStockSync } from '../services/stockSync/stockScheduler';

const router = Router();

function secretsEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function secretOk(secret: string): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  const settings = await getSyncSettings();
  return secretsEqual(secret, settings.webhookSecret);
}

function pingBody() {
  return {
    version: '1.0.0',
    name: 'ivf-dashboard',
    time: new Date().toISOString(),
  };
}

router.post('/ozon/:secret', async (req, res) => {
  try {
    if (!(await secretOk(req.params.secret))) {
      res.status(404).json({ error: 'not found' });
      return;
    }
    const type = String(req.body?.message_type ?? req.body?.type ?? '');
    if (type === 'TYPE_PING' || type === 'PING') {
      res.json(pingBody());
      return;
    }
    nudgeStockSync('webhook');
    res.json({ result: true });
  } catch {
    res.status(404).json({ error: 'not found' });
  }
});

router.post('/ym/:secret/notification', async (req, res) => {
  try {
    if (!(await secretOk(req.params.secret))) {
      res.status(404).json({ error: 'not found' });
      return;
    }
    const type = String(req.body?.notificationType ?? req.body?.type ?? '');
    if (type === 'PING') {
      res.json(pingBody());
      return;
    }
    nudgeStockSync('webhook');
    res.json({ result: true });
  } catch {
    res.status(404).json({ error: 'not found' });
  }
});

export default router;
