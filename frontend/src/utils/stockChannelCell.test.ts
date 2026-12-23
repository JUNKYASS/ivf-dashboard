import assert from 'node:assert/strict';
import test from 'node:test';
import type { StockSyncChannelMeta, StockSyncItem, StockSyncItemChannel } from '../types';
import { stockChannelCell } from './stockChannelCell';

const item: StockSyncItem = {
  article: 'DC-175210-byaz-koketkakrasniy',
  title: null,
  unit: 'pcs',
  onHand: 43,
  buffer: null,
  effectiveBuffer: 0,
  reserved: 3,
  published: 40,
  countedAt: '2026-12-20T13:07:32.662Z',
  oversell: false,
  channels: [],
};

const channel: StockSyncItemChannel = {
  channelId: 'ivf:wb',
  enabled: true,
  cardStatus: 'ok',
  lastPushedQty: null,
  lastPushedAt: null,
  lastError: null,
};

const meta: StockSyncChannelMeta = {
  id: 'ivf:wb',
  label: 'IVF WB',
  storeId: 'ivf',
  marketplace: 'wb',
  configured: true,
  warehouseId: '320984',
  warehouseName: 'Склад Иваново',
  stale: false,
};

test('без публикации песочные часы объясняют, что на витрину не писали', () => {
  const view = stockChannelCell(item, channel, meta, false);
  assert.equal(view.text, '40⏳');
  assert.equal(view.title, 'Публикация выключена — на витрину не отправляли');
  assert.equal(view.kind, 'wait');
});

test('при включённой публикации часы значат, что ещё не отправляли', () => {
  const view = stockChannelCell(item, channel, meta, true);
  assert.equal(view.title, 'Ещё не отправляли');
});
