import type { StockSyncChannelMeta, StockSyncItem, StockSyncItemChannel } from '../types';

export type StockChannelCellView = {
  text: string;
  title: string;
  kind: 'ok' | 'wait' | 'err' | 'off' | 'miss' | 'lock';
};

export function stockChannelCell(
  item: StockSyncItem,
  channel: StockSyncItemChannel,
  meta: StockSyncChannelMeta | undefined,
  publishEnabled: boolean,
): StockChannelCellView {
  if (!meta?.configured || !meta.warehouseId) {
    return { text: '🔒', title: !meta?.configured ? 'Нет ключей' : 'Склад не выбран', kind: 'lock' };
  }
  if (channel.cardStatus !== 'ok') {
    return { text: '—', title: 'Нет карточки на витрине', kind: 'miss' };
  }
  if (!channel.enabled) {
    const qty = channel.lastPushedQty ?? item.published;
    return { text: qty === null ? '—' : String(qty), title: 'Витрина выключена', kind: 'off' };
  }
  if (channel.lastError) {
    return { text: '⚠', title: channel.lastError, kind: 'err' };
  }
  const qty = channel.lastPushedQty;
  const pending = item.published !== null && qty !== item.published;
  if (pending) {
    return {
      text: `${item.published}⏳`,
      title: !publishEnabled
        ? 'Публикация выключена — на витрину не отправляли'
        : qty === null
          ? 'Ещё не отправляли'
          : `Последний пуш ${qty}, сейчас ${item.published}`,
      kind: 'wait',
    };
  }
  return { text: `●${qty ?? item.published ?? '—'}`, title: 'Синхронизировано', kind: 'ok' };
}
