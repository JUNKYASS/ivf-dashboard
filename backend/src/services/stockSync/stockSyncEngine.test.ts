import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMpDate, toIsoOrNull } from './mpDate';
import { nudgeDelayMs, remainingScheduleMs } from './stockScheduler';
import { reservedByArticle } from './stockSyncEngine';

test('reserve counts only active orders on enabled channels', () => {
  const reserved = reservedByArticle(
    [
      { article: 'DC-1', qty: 2, state: 'active', channelId: 'ivf:ozon' },
      { article: 'DC-1', qty: 1, state: 'active', channelId: 'ivf:wb' },
      { article: 'DC-1', qty: 4, state: 'shipped', channelId: 'ivf:ozon' },
      { article: 'DC-1', qty: 3, state: 'active', channelId: 'tk:ozon' },
    ],
    new Set(['DC-1|ivf:ozon', 'DC-1|ivf:wb']),
  );
  assert.equal(reserved.get('DC-1'), 3);
});

test('ym local datetime parses to utc', () => {
  const date = parseMpDate('20-12-2026 15:04:05');
  assert.ok(date);
  assert.equal(date.toISOString(), '2026-12-20T12:04:05.000Z');
  assert.equal(toIsoOrNull('2026-12-20T12:00:00.000Z'), '2026-12-20T12:00:00.000Z');
});

test('nudge waits until 35s after last start', () => {
  assert.equal(nudgeDelayMs(0, 1_000), 0);
  assert.equal(nudgeDelayMs(1_000, 10_000), 26_000);
  assert.equal(nudgeDelayMs(1_000, 40_000), 0);
});

test('scheduled wait counts down to zero', () => {
  assert.equal(remainingScheduleMs(0, 5_000), 0);
  assert.equal(remainingScheduleMs(40_000, 12_000), 28_000);
  assert.equal(remainingScheduleMs(40_000, 41_000), 0);
});
