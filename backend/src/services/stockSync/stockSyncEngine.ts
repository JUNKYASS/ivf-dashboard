import { BEDDING_ARTICLE_PREFIXES } from '../../constants';
import { getArticlePrefix, normalizeArticle } from '../mappingLookupService';
import { createAdapter } from './adapters/createAdapter';
import { scanMarketplaceArticles } from './catalogScan';
import { STOCK_CHANNELS, getChannel, toChannelArticle, toPoolArticle } from './channels';
import { toIsoOrNull, parseMpDate } from './mpDate';
import { decideShipment } from './orderLifecycle';
import { advanceOrderState } from './orderStatus';
import { effectiveBuffer, publishedQty } from './stockMath';
import {
  applyShipment,
  cleanupOldRows,
  finishRun,
  getSyncSettings,
  insertPushLog,
  insertRun,
  listChannelWarehouses,
  listItemChannels,
  listItems,
  listOrders,
  saveChannelRef,
  saveChannelWarehouse,
  savePushResult,
  upsertOrder,
  withAdvisoryLock,
  type StockChannelRow,
  type StockItemRow,
  type StockOrderRow,
} from './stockRepository';
import type { ChannelId, OrderState, PushItem, SyncTrigger } from './types';

const LOOKBACK_DAYS = 14;
const REF_TTL_MS = 6 * 60 * 60 * 1000;

export type ChannelRunSummary = {
  channelId: ChannelId;
  orders: number;
  pushed: number;
  errors: number;
  error?: string;
  warnings?: string[];
};

export type SyncRunResult = {
  skipped?: 'busy';
  runId?: number;
  status?: string;
  dryRun?: boolean;
  channels?: ChannelRunSummary[];
};

type PreviousStateMap = Map<string, OrderState | null>;

function orderKey(channelId: ChannelId, orderId: string, lineKey: string): string {
  return `${channelId}:${orderId}:${lineKey}`;
}

function itemByKey(items: StockItemRow[]): Map<string, StockItemRow> {
  return new Map(items.map((item) => [normalizeArticle(item.article), item]));
}

export function reservedByArticle(
  orders: Array<{ article: string; qty: number; state: string; channelId: ChannelId }>,
  enabled: Set<string>,
): Map<string, number> {
  const reserved = new Map<string, number>();
  for (const order of orders) {
    if (order.state !== 'active') continue;
    if (!enabled.has(`${order.article}|${order.channelId}`)) continue;
    reserved.set(order.article, (reserved.get(order.article) ?? 0) + order.qty);
  }
  return reserved;
}

async function ensureWarehouses(): Promise<void> {
  const saved = await listChannelWarehouses();
  for (const row of saved) {
    if (row.warehouseId) continue;
    const adapter = createAdapter(row.channelId);
    if (!adapter.configured) continue;
    try {
      const warehouses = await adapter.listWarehouses();
      if (warehouses.length === 1) {
        await saveChannelWarehouse(row.channelId, warehouses[0].id, warehouses[0].name);
      }
    } catch {
      // Склад выберут в настройках.
    }
  }
}

export async function refreshChannelRefs(force = false): Promise<void> {
  const items = await listItems();
  if (items.length === 0) return;
  const channels = await listItemChannels();
  const staleBefore = Date.now() - REF_TTL_MS;

  for (const channel of STOCK_CHANNELS) {
    const adapter = createAdapter(channel.id);
    if (!adapter.configured) continue;
    const rows = channels.filter((row) => row.channelId === channel.id);
    const needs =
      force || rows.some((row) => !row.refsCheckedAt || Date.parse(row.refsCheckedAt) < staleBefore);
    if (!needs) continue;

    const mpArticles = items.map((item) => toChannelArticle(item.article, channel.storeId));
    try {
      const refs = await adapter.resolveRefs(mpArticles);
      for (const item of items) {
        const mpArticle = toChannelArticle(item.article, channel.storeId);
        const ref = refs.get(normalizeArticle(mpArticle)) ?? null;
        await saveChannelRef(item.article, channel.id, ref ? 'ok' : 'missing', ref);
      }
    } catch (error) {
      console.warn(
        `Карточки ${channel.id}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }
}

async function ingestChannel(
  channelId: ChannelId,
  items: Map<string, StockItemRow>,
  channelRows: StockChannelRow[],
  previousStates: PreviousStateMap,
): Promise<{ orders: number; warnings: string[] }> {
  const adapter = createAdapter(channelId);
  if (!adapter.configured) return { orders: 0, warnings: [] };

  const enabled = new Set(
    channelRows.filter((row) => row.channelId === channelId && row.enabled).map((row) => row.article),
  );
  const existing = (await listOrders()).filter((order) => order.channelId === channelId);
  const previous = new Map(existing.map((order) => [`${order.orderId}:${order.lineKey}`, order]));
  const openOrderIds = existing.filter((order) => order.state === 'active').map((order) => order.orderId);

  const lines = await adapter.fetchOrders({ lookbackDays: LOOKBACK_DAYS, openOrderIds });
  const warnings: string[] = [];
  let orders = 0;
  const storeId = getChannel(channelId).storeId;

  for (const line of lines) {
    const poolArticle = toPoolArticle(line.mpArticle, storeId);
    const item = items.get(normalizeArticle(poolArticle));
    if (!item || !enabled.has(item.article)) continue;

    const prev = previous.get(`${line.orderId}:${line.lineKey}`);
    const state = advanceOrderState(prev?.state ?? null, line.state);
    previousStates.set(orderKey(channelId, line.orderId, line.lineKey), prev?.state ?? null);

    await upsertOrder({
      channelId,
      orderId: line.orderId,
      lineKey: line.lineKey,
      article: item.article,
      qty: line.qty,
      state,
      mpStatus: line.mpStatus,
      createdAtMp: toIsoOrNull(line.createdAtMp),
    });
    if (line.warning) warnings.push(`${line.orderId}: ${line.warning}`);
    orders += 1;
  }

  return { orders, warnings };
}

export async function applyShipments(previousStates: PreviousStateMap = new Map()): Promise<void> {
  const items = itemByKey(await listItems());
  const orders = await listOrders();

  for (const order of orders) {
    if (order.state !== 'shipped' || order.shipmentApplied) continue;
    const item = items.get(normalizeArticle(order.article));
    if (!item) continue;

    const key = orderKey(order.channelId, order.orderId, order.lineKey);
    const previousState = previousStates.has(key) ? previousStates.get(key) ?? null : 'shipped';
    const decision = decideShipment({
      previousState,
      nextState: order.state,
      shipmentApplied: order.shipmentApplied,
      createdAtMp: parseMpDate(order.createdAtMp),
      countedAt: item.countedAt ? new Date(item.countedAt) : null,
    });
    if (decision === 'noop') continue;

    await applyShipment({
      channelId: order.channelId,
      orderId: order.orderId,
      lineKey: order.lineKey,
      article: order.article,
      qty: order.qty,
      decrement: decision === 'decrement',
      reasonRef: `${order.channelId}:${order.orderId}`,
    });
  }
}

async function publishChannel(
  channelId: ChannelId,
  runId: number,
  dryRun: boolean,
  published: Map<string, number>,
  channelRows: StockChannelRow[],
  warehouseId: string | null,
): Promise<ChannelRunSummary> {
  const summary: ChannelRunSummary = { channelId, orders: 0, pushed: 0, errors: 0 };
  const adapter = createAdapter(channelId);
  if (!adapter.configured) {
    summary.error = 'Нет ключей';
    return summary;
  }
  if (!warehouseId) {
    summary.error = 'Не выбран склад';
    return summary;
  }

  const channel = getChannel(channelId);
  const items: PushItem[] = [];
  for (const row of channelRows) {
    if (row.channelId !== channelId || !row.enabled || row.cardStatus !== 'ok' || !row.mpRef) continue;
    const qty = published.get(row.article);
    if (qty === undefined) continue;
    items.push({
      article: row.article,
      mpArticle: toChannelArticle(row.article, channel.storeId),
      ref: row.mpRef,
      qty,
    });
  }

  if (items.length === 0) return summary;

  if (dryRun) {
    for (const item of items) {
      await insertPushLog(runId, channelId, item.article, item.qty, true, 'dry-run');
      summary.pushed += 1;
    }
    return summary;
  }

  const results = await adapter.pushStocks(warehouseId, items);
  const byArticle = new Map(results.map((result) => [result.article, result]));
  for (const item of items) {
    const result = byArticle.get(item.article) ?? { article: item.article, ok: false, error: 'Нет ответа' };
    await insertPushLog(runId, channelId, item.article, item.qty, result.ok, result.error ?? null);
    await savePushResult(item.article, channelId, item.qty, result.ok, result.ok ? null : result.error ?? 'Ошибка');
    if (result.ok) summary.pushed += 1;
    else summary.errors += 1;
  }
  return summary;
}

/** Подтянуть заказы без списания. Нужен перед пересчётом полки. */
export async function ingestOrdersOnly(): Promise<void> {
  const items = itemByKey(await listItems());
  const channelRows = await listItemChannels();
  const previousStates: PreviousStateMap = new Map();
  await Promise.allSettled(
    STOCK_CHANNELS.map((channel) => ingestChannel(channel.id, items, channelRows, previousStates)),
  );
}

export async function runCycle(trigger: SyncTrigger): Promise<SyncRunResult> {
  const locked = await withAdvisoryLock(async () => {
    const settings = await getSyncSettings();
    const dryRun = !settings.publishEnabled;
    const runId = await insertRun(trigger);
    const channelSummaries: ChannelRunSummary[] = [];

    try {
      await ensureWarehouses();
      await refreshChannelRefs(false);

      const items = itemByKey(await listItems());
      let channelRows = await listItemChannels();
      const previousStates: PreviousStateMap = new Map();
      const ingest = await Promise.allSettled(
        STOCK_CHANNELS.map((channel) => ingestChannel(channel.id, items, channelRows, previousStates)),
      );
      ingest.forEach((result, index) => {
        const channelId = STOCK_CHANNELS[index].id;
        if (result.status === 'fulfilled') {
          channelSummaries.push({
            channelId,
            orders: result.value.orders,
            pushed: 0,
            errors: 0,
            warnings: result.value.warnings.slice(0, 20),
          });
        } else {
          const message = result.reason instanceof Error ? result.reason.message : 'Ошибка заказов';
          channelSummaries.push({ channelId, orders: 0, pushed: 0, errors: 1, error: message });
        }
      });

      await applyShipments(previousStates);

      const freshItems = await listItems();
      channelRows = await listItemChannels();
      const enabled = new Set(
        channelRows.filter((row) => row.enabled).map((row) => `${row.article}|${row.channelId}`),
      );
      const reserved = reservedByArticle(await listOrders(), enabled);
      const published = new Map<string, number>();
      for (const item of freshItems) {
        if (!item.countedAt) continue;
        published.set(
          item.article,
          publishedQty(
            item.onHand,
            reserved.get(item.article) ?? 0,
            effectiveBuffer(item.buffer, settings.defaultBuffer),
          ),
        );
      }

      const warehouses = await listChannelWarehouses();
      const pushes = await Promise.allSettled(
        STOCK_CHANNELS.map(async (channel) => {
          const warehouseId = warehouses.find((row) => row.channelId === channel.id)?.warehouseId ?? null;
          return publishChannel(channel.id, runId, dryRun, published, channelRows, warehouseId);
        }),
      );
      pushes.forEach((result, index) => {
        const channelId = STOCK_CHANNELS[index].id;
        const current = channelSummaries.find((row) => row.channelId === channelId);
        if (!current) return;
        if (result.status === 'fulfilled') {
          current.pushed = result.value.pushed;
          current.errors += result.value.errors;
          if (result.value.error) current.error = result.value.error;
        } else {
          current.errors += 1;
          current.error = result.reason instanceof Error ? result.reason.message : 'Ошибка публикации';
        }
      });

      await cleanupOldRows();
      const failed = channelSummaries.some(
        (row) => row.errors > 0 || (row.error !== undefined && row.error !== 'Нет ключей'),
      );
      const status = failed ? 'partial' : 'ok';
      await finishRun(runId, status, { dryRun, channels: channelSummaries });
      return { runId, status, dryRun, channels: channelSummaries };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Цикл синхронизации упал';
      await finishRun(runId, 'failed', { error: message, channels: channelSummaries });
      throw error;
    }
  });

  if (locked && typeof locked === 'object' && 'skipped' in locked) return locked;
  return locked as SyncRunResult;
}

export async function suggestCatalogArticles(): Promise<string[]> {
  const existing = new Set((await listItems()).map((item) => normalizeArticle(item.article)));
  const articles = await scanMarketplaceArticles();
  return articles
    .filter((article) => (BEDDING_ARTICLE_PREFIXES as readonly string[]).includes(getArticlePrefix(article)))
    .filter((article) => !existing.has(normalizeArticle(article)))
    .sort((a, b) => a.localeCompare(b, 'ru'));
}

export function enabledChannelSet(rows: StockChannelRow[]): Set<string> {
  return new Set(rows.filter((row) => row.enabled).map((row) => `${row.article}|${row.channelId}`));
}

export function publishedForItem(
  item: StockItemRow,
  reserved: number,
  defaultBuffer: number,
): number | null {
  if (!item.countedAt) return null;
  return publishedQty(item.onHand, reserved, effectiveBuffer(item.buffer, defaultBuffer));
}

export type { StockOrderRow };
