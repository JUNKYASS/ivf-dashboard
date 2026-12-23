import { createAdapter } from './adapters/createAdapter';
import { STOCK_CHANNELS } from './channels';
import { effectiveBuffer } from './stockMath';
import {
  getSyncSettings,
  listChannelWarehouses,
  listItemChannels,
  listItems,
  listMovements,
  listOrders,
  listRuns,
} from './stockRepository';
import { stockSyncRuntime } from './stockScheduler';
import { enabledChannelSet, publishedForItem, reservedByArticle } from './stockSyncEngine';
import type { ChannelId } from './types';

export async function getStockOverview() {
  const [settings, items, channels, orders, warehouses, runs] = await Promise.all([
    getSyncSettings(),
    listItems(),
    listItemChannels(),
    listOrders(),
    listChannelWarehouses(),
    listRuns(12),
  ]);

  const reserved = reservedByArticle(orders, enabledChannelSet(channels));
  const channelMeta = STOCK_CHANNELS.map((channel) => {
    const adapter = createAdapter(channel.id);
    const warehouse = warehouses.find((row) => row.channelId === channel.id);
    return {
      id: channel.id,
      label: channel.label,
      storeId: channel.storeId,
      marketplace: channel.marketplace,
      configured: adapter.configured,
      warehouseId: warehouse?.warehouseId ?? null,
      warehouseName: warehouse?.warehouseName ?? null,
      stale: channelFailStreak(runs, channel.id) >= 3,
    };
  });

  return {
    settings: {
      autoEnabled: settings.autoEnabled,
      intervalMin: settings.intervalMin,
      defaultBuffer: settings.defaultBuffer,
      publishEnabled: settings.publishEnabled,
    },
    runtime: stockSyncRuntime(),
    channels: channelMeta,
    lastRun: runs[0] ?? null,
    items: items.map((item) => {
      const reservedQty = reserved.get(item.article) ?? 0;
      const published = publishedForItem(item, reservedQty, settings.defaultBuffer);
      return {
        article: item.article,
        title: item.title,
        unit: item.unit,
        onHand: item.onHand,
        buffer: item.buffer,
        effectiveBuffer: effectiveBuffer(item.buffer, settings.defaultBuffer),
        reserved: reservedQty,
        published,
        countedAt: item.countedAt,
        oversell: item.onHand < 0 || reservedQty > item.onHand,
        channels: channels
          .filter((row) => row.article === item.article)
          .map((row) => ({
            channelId: row.channelId,
            enabled: row.enabled,
            cardStatus: row.cardStatus,
            lastPushedQty: row.lastPushedQty,
            lastPushedAt: row.lastPushedAt,
            lastError: row.lastError,
          })),
      };
    }),
  };
}

function channelFailStreak(
  runs: Array<{ status: string; summary: unknown }>,
  channelId: ChannelId,
): number {
  let streak = 0;
  for (const run of runs) {
    if (run.status === 'running') continue;
    const summary = run.summary as { channels?: Array<{ channelId?: string; errors?: number; error?: string }> } | null;
    const channel = summary?.channels?.find((row) => row.channelId === channelId);
    const failed = Boolean(channel && ((channel.errors ?? 0) > 0 || (channel.error && channel.error !== 'Нет ключей')));
    if (!failed) break;
    streak += 1;
  }
  return streak;
}

export async function getStockJournal() {
  const [runs, movements] = await Promise.all([listRuns(30), listMovements(50)]);
  return { runs, movements };
}

export async function getStockSettingsView(origin: string) {
  const settings = await getSyncSettings();
  const warehouses = await listChannelWarehouses();
  const channels = [];
  for (const channel of STOCK_CHANNELS) {
    const adapter = createAdapter(channel.id);
    let options: Array<{ id: string; name: string }> = [];
    let error: string | null = null;
    if (adapter.configured) {
      try {
        options = await adapter.listWarehouses();
      } catch (err) {
        error = err instanceof Error ? err.message : 'Не удалось получить склады';
      }
    }
    const saved = warehouses.find((row) => row.channelId === channel.id);
    channels.push({
      id: channel.id,
      label: channel.label,
      storeId: channel.storeId,
      marketplace: channel.marketplace,
      configured: adapter.configured,
      warehouseId: saved?.warehouseId ?? null,
      warehouseName: saved?.warehouseName ?? null,
      warehouses: options,
      error,
    });
  }

  return {
    autoEnabled: settings.autoEnabled,
    intervalMin: settings.intervalMin,
    defaultBuffer: settings.defaultBuffer,
    publishEnabled: settings.publishEnabled,
    webhookSecret: settings.webhookSecret,
    webhookUrls: {
      ozon: `${origin}/api/webhooks/ozon/${settings.webhookSecret}`,
      ym: `${origin}/api/webhooks/ym/${settings.webhookSecret}/notification`,
    },
    channels,
  };
}
