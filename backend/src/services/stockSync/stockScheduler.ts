import { isDatabaseConfigured } from '../../db/pool';
import { getSyncSettings } from './stockRepository';
import { runCycle } from './stockSyncEngine';
import type { SyncTrigger } from './types';

export const NUDGE_GAP_MS = 35_000;

let timer: NodeJS.Timeout | null = null;
let lastStart = 0;
let pending: SyncTrigger | null = null;
let running = false;
let nudgeAt = 0;

export function nudgeDelayMs(lastStartAt: number, now: number, gapMs = NUDGE_GAP_MS): number {
  if (!lastStartAt) return 0;
  return Math.max(gapMs - (now - lastStartAt), 0);
}

export function remainingScheduleMs(scheduledAt: number, now: number): number {
  if (!scheduledAt) return 0;
  return Math.max(scheduledAt - now, 0);
}

async function execute(trigger: SyncTrigger): Promise<void> {
  if (running) {
    pending = trigger;
    return;
  }
  running = true;
  nudgeAt = 0;
  lastStart = Date.now();
  try {
    await runCycle(trigger);
  } catch (error) {
    console.error('Синхронизация остатков:', error instanceof Error ? error.message : error);
  } finally {
    running = false;
    if (pending) {
      const next = pending;
      pending = null;
      scheduleNudge(next);
    } else {
      await armAuto();
    }
  }
}

function scheduleNudge(trigger: SyncTrigger): void {
  const wait = nudgeDelayMs(lastStart, Date.now());
  nudgeAt = Date.now() + wait;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    void execute(trigger);
  }, wait);
}

async function armAuto(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!isDatabaseConfigured()) return;
  try {
    const settings = await getSyncSettings();
    if (!settings.autoEnabled) return;
    const elapsed = lastStart ? Date.now() - lastStart : 0;
    const wait = Math.max(settings.intervalMin * 60_000 - elapsed, 1_000);
    timer = setTimeout(() => {
      void execute('auto');
    }, wait);
  } catch (error) {
    console.warn('Планировщик остатков не запущен:', error instanceof Error ? error.message : error);
  }
}

export async function startStockScheduler(): Promise<void> {
  await armAuto();
}

export async function rescheduleStockSync(): Promise<void> {
  if (running) return;
  await armAuto();
}

export function nudgeStockSync(trigger: SyncTrigger): { scheduledInMs: number } {
  const wait = nudgeDelayMs(lastStart, Date.now());
  scheduleNudge(trigger);
  return { scheduledInMs: wait };
}

export function stockSyncRuntime(): {
  running: boolean;
  lastStart: number;
  pending: boolean;
  scheduledInMs: number;
} {
  return {
    running,
    lastStart,
    pending: pending !== null,
    scheduledInMs: running ? 0 : remainingScheduleMs(nudgeAt, Date.now()),
  };
}
