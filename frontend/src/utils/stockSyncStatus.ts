export type StockSyncRuntimeView = {
  running: boolean;
  scheduledInMs: number;
};

export type StockSyncRunView = {
  id: number;
  finishedAt: string | null;
  status: string;
  summary: unknown;
};

export function secondsLeft(ms: number): number {
  return Math.max(0, Math.ceil(ms / 1000));
}

export function syncWaitLabel(scheduledInMs: number): string {
  const sec = secondsLeft(scheduledInMs);
  return sec > 0 ? `Старт через ${sec} с` : 'Запускаем цикл';
}

export function syncRuntimeLabel(runtime: StockSyncRuntimeView): string | null {
  if (runtime.running) return 'Идёт цикл';
  if (runtime.scheduledInMs > 0) return syncWaitLabel(runtime.scheduledInMs);
  return null;
}

export function isDryRun(summary: unknown): boolean {
  return Boolean(summary && typeof summary === 'object' && (summary as { dryRun?: boolean }).dryRun);
}

export function syncFinishNotice(run: { status: string; summary: unknown }, publishEnabled: boolean): string {
  if (run.status === 'failed') return 'Цикл упал. Смотрите журнал.';
  if (isDryRun(run.summary) || !publishEnabled) {
    return 'Проверка закончена, на маркетплейсы не писали. Чтобы отправить остатки: Настройки → «Публиковать на маркетплейсы», затем снова «Синхронизировать сейчас».';
  }
  if (run.status === 'partial') return 'Цикл закончен, часть витрин с ошибкой. Смотрите журнал.';
  return 'Остатки отправлены на витрины.';
}

export const NOTICE_TTL_MS = 5_000;

export function noticePopupVisible(opts: { hasNotice: boolean; timedOpen: boolean }): boolean {
  return opts.hasNotice && opts.timedOpen;
}

export function syncTipVisible(opts: { hovered: boolean; hiddenByClick: boolean }): boolean {
  return opts.hovered && !opts.hiddenByClick;
}

export const CATALOG_BUTTON_TIP = {
  title: 'Подтянуть из каталогов',
  body: 'Сканирует Ozon, WB и ЯМ и показывает артикулы белья SHF, DC и PC, которых ещё нет в таблице. В таблицу ничего не кладёт, пока не нажмёте «Добавить выбранные». Остаток нужно вписать отдельно. Скан кабинетов занимает около полминуты.',
};

export function cycleStillOpen(opts: {
  watchAfterId: number;
  lastRun: StockSyncRunView | null;
  running: boolean;
  scheduledInMs: number;
}): boolean {
  if (opts.running || opts.scheduledInMs > 0) return true;
  const run = opts.lastRun;
  if (!run || run.id <= opts.watchAfterId) return true;
  return !run.finishedAt || run.status === 'running';
}
