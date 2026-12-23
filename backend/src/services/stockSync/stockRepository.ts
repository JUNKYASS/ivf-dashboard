import crypto from 'crypto';
import { ensureSchema, getPool, isDatabaseConfigured } from '../../db/pool';
import { STOCK_CHANNELS } from './channels';
import type { CardStatus, ChannelId, MpRef, OrderState, SyncTrigger } from './types';

export class StockStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StockStorageError';
  }
}

export type StockItemRow = {
  article: string;
  title: string | null;
  unit: string;
  onHand: number;
  buffer: number | null;
  countedAt: string | null;
};

export type StockChannelRow = {
  article: string;
  channelId: ChannelId;
  enabled: boolean;
  mpRef: MpRef | null;
  cardStatus: CardStatus;
  refsCheckedAt: string | null;
  lastPushedQty: number | null;
  lastPushedAt: string | null;
  lastError: string | null;
};

export type StockOrderRow = {
  channelId: ChannelId;
  orderId: string;
  lineKey: string;
  article: string;
  qty: number;
  state: OrderState;
  mpStatus: string | null;
  createdAtMp: string | null;
  shipmentApplied: boolean;
};

export type StockSyncSettings = {
  autoEnabled: boolean;
  intervalMin: number;
  defaultBuffer: number;
  publishEnabled: boolean;
  webhookSecret: string;
};

export type ChannelWarehouse = {
  channelId: ChannelId;
  warehouseId: string | null;
  warehouseName: string | null;
};

function requireDatabase(): void {
  if (!isDatabaseConfigured()) {
    throw new StockStorageError('База данных не настроена (DATABASE_URL)');
  }
}

async function ready(): Promise<void> {
  requireDatabase();
  await ensureSchema();
  await ensureSettingsRow();
}

function newSecret(): string {
  return crypto.randomBytes(24).toString('hex');
}

async function ensureSettingsRow(): Promise<void> {
  await getPool().query(
    `INSERT INTO stock_sync_settings (id, webhook_secret)
     VALUES (1, $1)
     ON CONFLICT (id) DO NOTHING`,
    [newSecret()],
  );
}

export async function getSyncSettings(): Promise<StockSyncSettings> {
  await ready();
  const { rows } = await getPool().query<{
    auto_enabled: boolean;
    interval_min: number;
    default_buffer: number;
    publish_enabled: boolean;
    webhook_secret: string;
  }>('SELECT auto_enabled, interval_min, default_buffer, publish_enabled, webhook_secret FROM stock_sync_settings WHERE id = 1');
  const row = rows[0];
  return {
    autoEnabled: row.auto_enabled,
    intervalMin: row.interval_min,
    defaultBuffer: row.default_buffer,
    publishEnabled: row.publish_enabled,
    webhookSecret: row.webhook_secret,
  };
}

export async function updateSyncSettings(patch: {
  autoEnabled?: boolean;
  intervalMin?: number;
  defaultBuffer?: number;
  publishEnabled?: boolean;
  rotateSecret?: boolean;
}): Promise<StockSyncSettings> {
  const current = await getSyncSettings();
  const next = {
    autoEnabled: patch.autoEnabled ?? current.autoEnabled,
    intervalMin: patch.intervalMin ?? current.intervalMin,
    defaultBuffer: patch.defaultBuffer ?? current.defaultBuffer,
    publishEnabled: patch.publishEnabled ?? current.publishEnabled,
    webhookSecret: patch.rotateSecret ? newSecret() : current.webhookSecret,
  };
  if (!Number.isInteger(next.intervalMin) || next.intervalMin < 1) {
    throw new StockStorageError('Интервал должен быть целым числом минут, не меньше 1');
  }
  if (!Number.isInteger(next.defaultBuffer) || next.defaultBuffer < 0) {
    throw new StockStorageError('Запас должен быть целым числом не меньше 0');
  }
  await getPool().query(
    `UPDATE stock_sync_settings
     SET auto_enabled = $1, interval_min = $2, default_buffer = $3, publish_enabled = $4, webhook_secret = $5
     WHERE id = 1`,
    [next.autoEnabled, next.intervalMin, next.defaultBuffer, next.publishEnabled, next.webhookSecret],
  );
  return next;
}

export async function listItems(): Promise<StockItemRow[]> {
  await ready();
  const { rows } = await getPool().query<{
    article: string;
    title: string | null;
    unit: string;
    on_hand: number;
    buffer: number | null;
    counted_at: Date | null;
  }>('SELECT article, title, unit, on_hand, buffer, counted_at FROM stock_items ORDER BY article');
  return rows.map((row) => ({
    article: row.article,
    title: row.title,
    unit: row.unit,
    onHand: row.on_hand,
    buffer: row.buffer,
    countedAt: row.counted_at ? row.counted_at.toISOString() : null,
  }));
}

export async function getItem(article: string): Promise<StockItemRow | null> {
  const items = await listItems();
  return items.find((item) => item.article === article) ?? null;
}

export async function insertItem(article: string, title: string | null): Promise<void> {
  await ready();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO stock_items (article, title) VALUES ($1, $2)
       ON CONFLICT (article) DO NOTHING`,
      [article, title],
    );
    for (const channel of STOCK_CHANNELS) {
      await client.query(
        `INSERT INTO stock_item_channels (article, channel_id)
         VALUES ($1, $2)
         ON CONFLICT (article, channel_id) DO NOTHING`,
        [article, channel.id],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteItem(article: string): Promise<void> {
  await ready();
  await getPool().query('DELETE FROM stock_items WHERE article = $1', [article]);
}

export async function updateItemFields(
  article: string,
  patch: { title?: string | null; buffer?: number | null; onHand?: number; countedAt?: Date },
): Promise<void> {
  await ready();
  const current = await getItem(article);
  if (!current) throw new StockStorageError('Артикул не найден');
  await getPool().query(
    `UPDATE stock_items
     SET title = $2, buffer = $3, on_hand = $4, counted_at = $5, updated_at = now()
     WHERE article = $1`,
    [
      article,
      patch.title === undefined ? current.title : patch.title,
      patch.buffer === undefined ? current.buffer : patch.buffer,
      patch.onHand ?? current.onHand,
      patch.countedAt ?? (current.countedAt ? new Date(current.countedAt) : null),
    ],
  );
}

export async function listItemChannels(): Promise<StockChannelRow[]> {
  await ready();
  const { rows } = await getPool().query<{
    article: string;
    channel_id: ChannelId;
    enabled: boolean;
    mp_ref: MpRef | null;
    card_status: CardStatus;
    refs_checked_at: Date | null;
    last_pushed_qty: number | null;
    last_pushed_at: Date | null;
    last_error: string | null;
  }>(
    `SELECT article, channel_id, enabled, mp_ref, card_status, refs_checked_at,
            last_pushed_qty, last_pushed_at, last_error
     FROM stock_item_channels`,
  );
  return rows.map((row) => ({
    article: row.article,
    channelId: row.channel_id,
    enabled: row.enabled,
    mpRef: row.mp_ref,
    cardStatus: row.card_status,
    refsCheckedAt: row.refs_checked_at ? row.refs_checked_at.toISOString() : null,
    lastPushedQty: row.last_pushed_qty,
    lastPushedAt: row.last_pushed_at ? row.last_pushed_at.toISOString() : null,
    lastError: row.last_error,
  }));
}

export async function setChannelEnabled(article: string, channelId: ChannelId, enabled: boolean): Promise<void> {
  await ready();
  await getPool().query(
    `UPDATE stock_item_channels SET enabled = $3 WHERE article = $1 AND channel_id = $2`,
    [article, channelId, enabled],
  );
}

export async function saveChannelRef(
  article: string,
  channelId: ChannelId,
  cardStatus: CardStatus,
  mpRef: MpRef | null,
): Promise<void> {
  await ready();
  await getPool().query(
    `UPDATE stock_item_channels
     SET card_status = $3, mp_ref = $4, refs_checked_at = now()
     WHERE article = $1 AND channel_id = $2`,
    [article, channelId, cardStatus, mpRef],
  );
}

export async function savePushResult(
  article: string,
  channelId: ChannelId,
  qty: number,
  ok: boolean,
  error: string | null,
): Promise<void> {
  await ready();
  await getPool().query(
    `UPDATE stock_item_channels
     SET last_pushed_qty = CASE WHEN $4 THEN $3 ELSE last_pushed_qty END,
         last_pushed_at = CASE WHEN $4 THEN now() ELSE last_pushed_at END,
         last_error = $5
     WHERE article = $1 AND channel_id = $2`,
    [article, channelId, qty, ok, error],
  );
}

export async function listChannelWarehouses(): Promise<ChannelWarehouse[]> {
  await ready();
  const { rows } = await getPool().query<{
    channel_id: ChannelId;
    warehouse_id: string | null;
    warehouse_name: string | null;
  }>('SELECT channel_id, warehouse_id, warehouse_name FROM stock_channel_settings');
  const byId = new Map(rows.map((row) => [row.channel_id, row]));
  return STOCK_CHANNELS.map((channel) => {
    const row = byId.get(channel.id);
    return {
      channelId: channel.id,
      warehouseId: row?.warehouse_id ?? null,
      warehouseName: row?.warehouse_name ?? null,
    };
  });
}

export async function saveChannelWarehouse(
  channelId: ChannelId,
  warehouseId: string | null,
  warehouseName: string | null,
): Promise<void> {
  await ready();
  await getPool().query(
    `INSERT INTO stock_channel_settings (channel_id, warehouse_id, warehouse_name)
     VALUES ($1, $2, $3)
     ON CONFLICT (channel_id) DO UPDATE
     SET warehouse_id = EXCLUDED.warehouse_id, warehouse_name = EXCLUDED.warehouse_name`,
    [channelId, warehouseId, warehouseName],
  );
}

export async function listOrders(): Promise<StockOrderRow[]> {
  await ready();
  const { rows } = await getPool().query<{
    channel_id: ChannelId;
    order_id: string;
    line_key: string;
    article: string;
    qty: number;
    state: OrderState;
    mp_status: string | null;
    created_at_mp: Date | null;
    shipment_applied: boolean;
  }>(
    `SELECT channel_id, order_id, line_key, article, qty, state, mp_status, created_at_mp, shipment_applied
     FROM stock_orders`,
  );
  return rows.map((row) => ({
    channelId: row.channel_id,
    orderId: row.order_id,
    lineKey: row.line_key,
    article: row.article,
    qty: row.qty,
    state: row.state,
    mpStatus: row.mp_status,
    createdAtMp: row.created_at_mp ? row.created_at_mp.toISOString() : null,
    shipmentApplied: row.shipment_applied,
  }));
}

export async function upsertOrder(row: {
  channelId: ChannelId;
  orderId: string;
  lineKey: string;
  article: string;
  qty: number;
  state: OrderState;
  mpStatus: string;
  createdAtMp: string | null;
}): Promise<StockOrderRow> {
  await ready();
  const { rows } = await getPool().query<{
    state: OrderState;
    shipment_applied: boolean;
    created_at_mp: Date | null;
  }>(
    `INSERT INTO stock_orders (
       channel_id, order_id, line_key, article, qty, state, mp_status, created_at_mp
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (channel_id, order_id, line_key) DO UPDATE
     SET qty = EXCLUDED.qty,
         state = EXCLUDED.state,
         mp_status = EXCLUDED.mp_status,
         created_at_mp = COALESCE(stock_orders.created_at_mp, EXCLUDED.created_at_mp),
         state_changed_at = CASE
           WHEN stock_orders.state IS DISTINCT FROM EXCLUDED.state THEN now()
           ELSE stock_orders.state_changed_at
         END
     RETURNING state, shipment_applied, created_at_mp`,
    [
      row.channelId,
      row.orderId,
      row.lineKey,
      row.article,
      row.qty,
      row.state,
      row.mpStatus,
      row.createdAtMp,
    ],
  );
  const saved = rows[0];
  return {
    channelId: row.channelId,
    orderId: row.orderId,
    lineKey: row.lineKey,
    article: row.article,
    qty: row.qty,
    state: saved.state,
    mpStatus: row.mpStatus,
    createdAtMp: saved.created_at_mp ? saved.created_at_mp.toISOString() : row.createdAtMp,
    shipmentApplied: saved.shipment_applied,
  };
}

export async function applyShipment(input: {
  channelId: ChannelId;
  orderId: string;
  lineKey: string;
  article: string;
  qty: number;
  decrement: boolean;
  reasonRef: string;
}): Promise<void> {
  await ready();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const marked = await client.query<{ qty: number }>(
      `UPDATE stock_orders
       SET shipment_applied = true
       WHERE channel_id = $1 AND order_id = $2 AND line_key = $3 AND shipment_applied = false
       RETURNING qty`,
      [input.channelId, input.orderId, input.lineKey],
    );
    if (marked.rowCount === 0) {
      await client.query('COMMIT');
      return;
    }
    if (input.decrement) {
      const updated = await client.query<{ on_hand: number }>(
        `UPDATE stock_items
         SET on_hand = on_hand - $2, updated_at = now()
         WHERE article = $1
         RETURNING on_hand`,
        [input.article, input.qty],
      );
      const onHandAfter = updated.rows[0]?.on_hand ?? 0;
      await client.query(
        `INSERT INTO stock_movements (article, delta, on_hand_after, reason, ref)
         VALUES ($1, $2, $3, 'shipment', $4)`,
        [input.article, -input.qty, onHandAfter, input.reasonRef],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function markShippedApplied(article: string): Promise<void> {
  await ready();
  await getPool().query(
    `UPDATE stock_orders
     SET shipment_applied = true
     WHERE article = $1 AND state = 'shipped' AND shipment_applied = false`,
    [article],
  );
}

export async function recordCount(article: string, onHand: number, reason: 'set' | 'excel'): Promise<number> {
  await ready();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<{ on_hand: number }>(
      'SELECT on_hand FROM stock_items WHERE article = $1 FOR UPDATE',
      [article],
    );
    if (!current.rows[0]) throw new StockStorageError('Артикул не найден');
    const previous = current.rows[0].on_hand;
    await client.query(
      `UPDATE stock_items SET on_hand = $2, counted_at = now(), updated_at = now() WHERE article = $1`,
      [article, onHand],
    );
    await client.query(
      `INSERT INTO stock_movements (article, delta, on_hand_after, reason, ref)
       VALUES ($1, $2, $3, $4, NULL)`,
      [article, onHand - previous, onHand, reason],
    );
    await client.query('COMMIT');
    return onHand;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function insertRun(trigger: SyncTrigger): Promise<number> {
  await ready();
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO stock_sync_runs (trigger, status) VALUES ($1, 'running') RETURNING id`,
    [trigger],
  );
  return Number(rows[0].id);
}

export async function finishRun(id: number, status: string, summary: unknown): Promise<void> {
  await getPool().query(
    `UPDATE stock_sync_runs SET finished_at = now(), status = $2, summary = $3 WHERE id = $1`,
    [id, status, summary],
  );
}

export async function insertPushLog(
  runId: number,
  channelId: ChannelId,
  article: string,
  qty: number,
  ok: boolean,
  error: string | null,
): Promise<void> {
  await getPool().query(
    `INSERT INTO stock_push_log (run_id, channel_id, article, qty, ok, error)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [runId, channelId, article, qty, ok, error],
  );
}

export async function listRuns(limit = 30): Promise<
  Array<{
    id: number;
    trigger: string;
    startedAt: string;
    finishedAt: string | null;
    status: string;
    summary: unknown;
  }>
> {
  await ready();
  const { rows } = await getPool().query<{
    id: string;
    trigger: string;
    started_at: Date;
    finished_at: Date | null;
    status: string;
    summary: unknown;
  }>(
    `SELECT id, trigger, started_at, finished_at, status, summary
     FROM stock_sync_runs ORDER BY id DESC LIMIT $1`,
    [limit],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    trigger: row.trigger,
    startedAt: row.started_at.toISOString(),
    finishedAt: row.finished_at ? row.finished_at.toISOString() : null,
    status: row.status,
    summary: row.summary,
  }));
}

export async function listMovements(limit = 50): Promise<
  Array<{
    id: number;
    article: string;
    delta: number;
    onHandAfter: number;
    reason: string;
    ref: string | null;
    createdAt: string;
  }>
> {
  await ready();
  const { rows } = await getPool().query<{
    id: string;
    article: string;
    delta: number;
    on_hand_after: number;
    reason: string;
    ref: string | null;
    created_at: Date;
  }>(
    `SELECT id, article, delta, on_hand_after, reason, ref, created_at
     FROM stock_movements ORDER BY id DESC LIMIT $1`,
    [limit],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    article: row.article,
    delta: row.delta,
    onHandAfter: row.on_hand_after,
    reason: row.reason,
    ref: row.ref,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function cleanupOldRows(): Promise<void> {
  await ready();
  await getPool().query(`DELETE FROM stock_push_log WHERE created_at < now() - interval '30 days'`);
  await getPool().query(`DELETE FROM stock_sync_runs WHERE started_at < now() - interval '30 days'`);
  await getPool().query(
    `DELETE FROM stock_orders
     WHERE state_changed_at < now() - interval '30 days'
       AND (state = 'cancelled' OR (state = 'shipped' AND shipment_applied = true))`,
  );
}

export async function withAdvisoryLock<T>(fn: () => Promise<T>): Promise<T | { skipped: 'busy' }> {
  await ready();
  const client = await getPool().connect();
  try {
    const lock = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_lock(87421001) AS locked');
    if (!lock.rows[0]?.locked) return { skipped: 'busy' };
    try {
      return await fn();
    } finally {
      await client.query('SELECT pg_advisory_unlock(87421001)');
    }
  } finally {
    client.release();
  }
}
