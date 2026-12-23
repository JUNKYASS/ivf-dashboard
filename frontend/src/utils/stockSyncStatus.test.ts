import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATALOG_BUTTON_TIP,
  cycleStillOpen,
  noticePopupVisible,
  syncFinishNotice,
  syncRuntimeLabel,
  syncTipVisible,
  syncWaitLabel,
} from './stockSyncStatus';

test('ожидание показывает секунды до старта', () => {
  assert.equal(syncWaitLabel(35_000), 'Старт через 35 с');
  assert.equal(syncWaitLabel(1), 'Старт через 1 с');
  assert.equal(syncWaitLabel(0), 'Запускаем цикл');
});

test('статус цикла важнее отсчёта', () => {
  assert.equal(syncRuntimeLabel({ running: true, scheduledInMs: 12_000 }), 'Идёт цикл');
  assert.equal(syncRuntimeLabel({ running: false, scheduledInMs: 12_000 }), 'Старт через 12 с');
  assert.equal(syncRuntimeLabel({ running: false, scheduledInMs: 0 }), null);
});

test('после dry-run объясняет, как отправить остатки', () => {
  const notice = syncFinishNotice({ status: 'ok', summary: { dryRun: true } }, false);
  assert.match(notice, /на маркетплейсы не писали/);
  assert.match(notice, /Публиковать на маркетплейсы/);
});

test('после живого пуша пишет, что остатки ушли', () => {
  assert.equal(syncFinishNotice({ status: 'ok', summary: { dryRun: false } }, true), 'Остатки отправлены на витрины.');
});

test('итог висит только свои 5 секунд', () => {
  assert.equal(noticePopupVisible({ hasNotice: true, timedOpen: true }), true);
  assert.equal(noticePopupVisible({ hasNotice: true, timedOpen: false }), false);
  assert.equal(noticePopupVisible({ hasNotice: false, timedOpen: true }), false);
});

test('подсказка кнопки пропадает после нажатия', () => {
  assert.equal(syncTipVisible({ hovered: true, hiddenByClick: false }), true);
  assert.equal(syncTipVisible({ hovered: true, hiddenByClick: true }), false);
  assert.equal(syncTipVisible({ hovered: false, hiddenByClick: false }), false);
});

test('подсказка каталога объясняет список и что в таблицу само не кладёт', () => {
  assert.equal(CATALOG_BUTTON_TIP.title, 'Подтянуть из каталогов');
  assert.match(CATALOG_BUTTON_TIP.body, /SHF, DC и PC/);
  assert.match(CATALOG_BUTTON_TIP.body, /ещё нет в таблице/);
  assert.match(CATALOG_BUTTON_TIP.body, /Добавить выбранные/);
  assert.match(CATALOG_BUTTON_TIP.body, /Остаток нужно вписать отдельно/);
});

test('цикл открыт, пока нет нового завершённого прогона', () => {
  assert.equal(
    cycleStillOpen({
      watchAfterId: 8,
      lastRun: { id: 8, finishedAt: '2026-12-20T13:15:10.308Z', status: 'ok', summary: {} },
      running: false,
      scheduledInMs: 0,
    }),
    true,
  );
  assert.equal(
    cycleStillOpen({
      watchAfterId: 8,
      lastRun: { id: 9, finishedAt: null, status: 'running', summary: null },
      running: true,
      scheduledInMs: 0,
    }),
    true,
  );
  assert.equal(
    cycleStillOpen({
      watchAfterId: 8,
      lastRun: { id: 9, finishedAt: '2026-12-20T13:16:10.000Z', status: 'ok', summary: { dryRun: true } },
      running: false,
      scheduledInMs: 0,
    }),
    false,
  );
});
