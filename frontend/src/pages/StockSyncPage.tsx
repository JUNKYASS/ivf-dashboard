import { useCallback, useEffect, useMemo, useState } from 'react';
import { stockSyncApi } from '../api/client';
import { CopyArticleButton } from '../components/CopyArticleButton';
import { StockChannelToggle } from '../components/StockChannelToggle';
import { StockExcelDialog } from '../components/StockExcelDialog';
import { StockSyncJournal } from '../components/StockSyncJournal';
import type { StockChannelId, StockSyncItem, StockSyncJournal as Journal, StockSyncOverview } from '../types';
import { sortCatalogArticles } from '../utils/stockCatalogSort';
import { groupStockChannelsByStore, marketplaceShortLabel } from '../utils/stockChannelGroups';
import {
  CATALOG_BUTTON_TIP,
  NOTICE_TTL_MS,
  cycleStillOpen,
  noticePopupVisible,
  syncFinishNotice,
  syncRuntimeLabel,
  syncTipVisible,
} from '../utils/stockSyncStatus';

type FilterId = 'all' | 'problems' | 'zero' | 'oversell';

function formatCounted(value: string | null): string {
  if (!value) return 'нет пересчёта';
  return `пересчёт ${new Date(value).toLocaleDateString('ru-RU')}`;
}

export function StockSyncPage() {
  const [overview, setOverview] = useState<StockSyncOverview | null>(null);
  const [journal, setJournal] = useState<Journal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterId>('all');
  const [excel, setExcel] = useState<File | null>(null);
  const [excelOpen, setExcelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTick, setNoticeTick] = useState(0);
  const [noticeTimedOpen, setNoticeTimedOpen] = useState(false);
  const [syncHover, setSyncHover] = useState(false);
  const [syncTipHidden, setSyncTipHidden] = useState(false);
  const [refsHover, setRefsHover] = useState(false);
  const [refsTipHidden, setRefsTipHidden] = useState(false);
  const [catalogHover, setCatalogHover] = useState(false);
  const [catalogTipHidden, setCatalogTipHidden] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newArticle, setNewArticle] = useState('');
  const [newQty, setNewQty] = useState('');
  const [catalog, setCatalog] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [watchAfterId, setWatchAfterId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [next, nextJournal] = await Promise.all([stockSyncApi.overview(), stockSyncApi.journal()]);
    setOverview(next);
    setJournal(nextJournal);
  }, []);

  const closeExcel = useCallback(() => {
    setExcelOpen(false);
    setExcel(null);
  }, []);

  useEffect(() => {
    void load().catch((err: Error) => setError(err.message));
  }, [load]);

  useEffect(() => {
    if (!overview || watchAfterId !== null) return;
    if (overview.runtime.running || (overview.runtime.scheduledInMs ?? 0) > 0) {
      setWatchAfterId(overview.runtime.running ? Math.max((overview.lastRun?.id ?? 1) - 1, 0) : (overview.lastRun?.id ?? 0));
    }
  }, [overview, watchAfterId]);

  useEffect(() => {
    if (watchAfterId === null) return;
    const timer = window.setInterval(() => {
      void load().catch((err: Error) => setError(err.message));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [watchAfterId, load]);

  useEffect(() => {
    if (watchAfterId === null || !overview) return;
    const scheduledInMs = overview.runtime.scheduledInMs ?? 0;
    if (
      cycleStillOpen({
        watchAfterId,
        lastRun: overview.lastRun,
        running: overview.runtime.running,
        scheduledInMs,
      })
    ) {
      return;
    }
    setWatchAfterId(null);
    if (overview.lastRun) showNotice(syncFinishNotice(overview.lastRun, overview.settings.publishEnabled));
  }, [overview, watchAfterId]);

  useEffect(() => {
    if (!notice) {
      setNoticeTimedOpen(false);
      return;
    }
    setNoticeTimedOpen(true);
    const timer = window.setTimeout(() => setNoticeTimedOpen(false), NOTICE_TTL_MS);
    return () => window.clearTimeout(timer);
  }, [notice, noticeTick]);

  const visible = useMemo(() => {
    if (!overview) return [];
    const needle = query.trim().toLowerCase();
    return overview.items.filter((item) => {
      if (needle && !item.article.toLowerCase().includes(needle)) return false;
      if (filter === 'problems') {
        return item.channels.some((channel) => channel.lastError || channel.cardStatus === 'missing');
      }
      if (filter === 'zero') return item.published === 0;
      if (filter === 'oversell') return item.oversell;
      return true;
    });
  }, [overview, query, filter]);

  const storeGroups = useMemo(() => groupStockChannelsByStore(overview?.channels ?? []), [overview]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setBusy(false);
    }
  };

  const showNotice = (text: string) => {
    setNotice(text);
    setNoticeTick((tick) => tick + 1);
  };

  const watchCycle = (fromId: number) => {
    setWatchAfterId(fromId);
    setNotice(null);
  };

  const saveQty = (item: StockSyncItem, raw: string) => {
    const qty = Number(raw);
    if (!Number.isInteger(qty) || qty < 0 || qty === item.onHand) return;
    void run(async () => {
      const fromId = overview?.lastRun?.id ?? 0;
      const result = await stockSyncApi.patchItem(item.article, { onHand: qty });
      if (result.scheduledInMs !== undefined) watchCycle(fromId);
    });
  };

  const saveBuffer = (item: StockSyncItem, raw: string) => {
    const buffer = raw.trim() === '' ? null : Number(raw);
    if (buffer !== null && (!Number.isInteger(buffer) || buffer < 0)) return;
    if (buffer === item.buffer) return;
    void run(async () => {
      await stockSyncApi.patchItem(item.article, { buffer });
    });
  };

  if (!overview && !error) {
    return (
      <div>
        <h1 className="page-title">Остатки</h1>
        <div className="spinner" />
      </div>
    );
  }

  const runtimeLabel = overview
    ? syncRuntimeLabel({
        running: overview.runtime.running,
        scheduledInMs: overview.runtime.scheduledInMs ?? 0,
      })
    : null;
  const cycleBusy = watchAfterId !== null || Boolean(runtimeLabel);
  const noticeVisible = noticePopupVisible({
    hasNotice: Boolean(notice),
    timedOpen: noticeTimedOpen,
  });
  const syncTipOpen = syncTipVisible({
    hovered: syncHover,
    hiddenByClick: syncTipHidden,
  });
  const refsTipOpen = syncTipVisible({
    hovered: refsHover,
    hiddenByClick: refsTipHidden,
  });
  const catalogTipOpen = syncTipVisible({
    hovered: catalogHover,
    hiddenByClick: catalogTipHidden,
  });

  const counts = {
    all: overview?.items.length ?? 0,
    problems: overview?.items.filter((item) => item.channels.some((channel) => channel.lastError || channel.cardStatus === 'missing')).length ?? 0,
    zero: overview?.items.filter((item) => item.published === 0).length ?? 0,
    oversell: overview?.items.filter((item) => item.oversell).length ?? 0,
  };

  return (
    <div className="stock-sync-page">
      <h1 className="page-title">Остатки</h1>

      <section className="section clay-card">
        <div className="orders-actions stock-toolbar">
          <span
            className="stock-sync-anchor"
            onMouseEnter={() => setSyncHover(true)}
            onMouseLeave={() => {
              setSyncHover(false);
              setSyncTipHidden(false);
            }}
          >
            <button
              type="button"
              className="clay-btn"
              disabled={busy || cycleBusy}
              onClick={() => {
                setSyncTipHidden(true);
                void run(async () => {
                  const fromId = overview?.lastRun?.id ?? 0;
                  await stockSyncApi.run();
                  watchCycle(fromId);
                });
              }}
            >
              Синхронизировать сейчас
            </button>
            {syncTipOpen && (
              <span className="stock-tip-popup" role="tooltip">
                <strong>Синхронизация сейчас</strong>
                Забирает заказы, пересчитывает резерв и число «На МП». Если публикация включена — записывает остаток на витрины. Если выключена — только проверка, кабинеты не меняются. Следующий цикл не раньше чем через 35 с.
              </span>
            )}
            {noticeVisible && notice && (
              <span className="stock-tip-popup stock-notice-popup" role="status">
                {notice}
              </span>
            )}
          </span>
          <span
            className="stock-tip stock-refs-anchor"
            onMouseEnter={() => setRefsHover(true)}
            onMouseLeave={() => {
              setRefsHover(false);
              setRefsTipHidden(false);
            }}
          >
            <button
              type="button"
              className="stock-icon-btn"
              disabled={busy || cycleBusy}
              aria-label="Обновить карточки"
              onClick={() => {
                setRefsTipHidden(true);
                void run(async () => {
                  setOverview(await stockSyncApi.refreshRefs());
                  showNotice('Карточки обновлены');
                });
              }}
            >
              <RefreshIcon />
            </button>
            {refsTipOpen && (
              <span className="stock-tip-popup" role="tooltip">
                <strong>Обновление карточек</strong>
                Проверяет, есть ли артикул на Ozon, WB и ЯМ. Без карточки остаток на эту витрину не уходит.
              </span>
            )}
          </span>
          <span className="section-hint">
            {overview?.settings.autoEnabled
              ? `Авто: каждые ${overview.settings.intervalMin} мин`
              : 'Авто выключено'}
            {overview?.lastRun ? ` · ${new Date(overview.lastRun.startedAt).toLocaleString('ru-RU')} ${overview.lastRun.status}` : ''}
          </span>
        </div>
        {runtimeLabel && <p className="stock-sync-status">{runtimeLabel}</p>}
        {overview?.channels.some((channel) => channel.stale) && (
          <p className="error-banner">Витрина не синхронизируется: три цикла подряд с ошибкой.</p>
        )}
        <div className="stock-add-accordion">
          <button
            type="button"
            className="stock-add-trigger"
            aria-expanded={addOpen}
            onClick={() => setAddOpen((open) => !open)}
          >
            Добавить артикул
            <span className="collapsible-chevron" aria-hidden />
          </button>
          {addOpen && (
            <>
              <div className="orders-actions stock-toolbar">
                <input
                  className="clay-input stock-article-input"
                  value={newArticle}
                  placeholder="Артикул"
                  onChange={(event) => setNewArticle(event.target.value)}
                />
                <input
                  className="clay-input stock-qty"
                  value={newQty}
                  placeholder="Физ."
                  onChange={(event) => setNewQty(event.target.value)}
                />
                <button
                  type="button"
                  className="clay-btn clay-btn-secondary"
                  disabled={busy || !newArticle.trim()}
                  onClick={() =>
                    void run(async () => {
                      const qty = newQty.trim() === '' ? undefined : Number(newQty);
                      const fromId = overview?.lastRun?.id ?? 0;
                      const result = await stockSyncApi.addItem(newArticle.trim(), qty);
                      setNewArticle('');
                      setNewQty('');
                      if (result.scheduledInMs !== undefined) watchCycle(fromId);
                    })
                  }
                >
                  Добавить
                </button>
              </div>
              <div className="stock-import-row">
                <button
                  type="button"
                  className="clay-btn clay-btn-secondary"
                  disabled={busy}
                  onClick={() => setExcelOpen(true)}
                >
                  Загрузить Excel
                </button>
                <span className="stock-or">или</span>
                <span
                  className="stock-tip stock-catalog-anchor"
                  onMouseEnter={() => setCatalogHover(true)}
                  onMouseLeave={() => {
                    setCatalogHover(false);
                    setCatalogTipHidden(false);
                  }}
                >
                  <button
                    type="button"
                    className="clay-btn clay-btn-secondary"
                    disabled={busy}
                    onClick={() => {
                      setCatalogTipHidden(true);
                      void run(async () => {
                        const data = await stockSyncApi.catalog();
                        const articles = sortCatalogArticles(data.articles);
                        setCatalog(articles);
                        setPicked(new Set(articles));
                      });
                    }}
                  >
                    Подтянуть из каталогов
                  </button>
                  {catalogTipOpen && (
                    <span className="stock-tip-popup" role="tooltip">
                      <strong>{CATALOG_BUTTON_TIP.title}</strong>
                      {CATALOG_BUTTON_TIP.body}
                    </span>
                  )}
                </span>
              </div>
            </>
          )}
        </div>
        <div className="stock-filters">
          <input
            className="clay-input stock-search"
            value={query}
            placeholder="Поиск"
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="orders-catalog-filters">
            {(
              [
                ['all', `Все ${counts.all}`],
                ['problems', `Проблемы ${counts.problems}`],
                ['zero', `Ноль ${counts.zero}`],
                ['oversell', `Перепродажа ${counts.oversell}`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`clay-btn${filter === id ? ' is-active' : ''}`}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && <p className="error-banner">{error}</p>}

      {catalog && (
        <section className="section clay-card">
          <h2>Есть в каталогах, нет в таблице</h2>
          <p className="section-hint">
            {catalog.length} артикулов белья нашлись на Ozon, WB или ЯМ, но их ещё нет в таблице остатков. Снимите лишние, оставьте нужные и нажмите «Добавить выбранные». В таблицу попадёт только артикул, физический остаток нужно вписать отдельно.
          </p>
          <div className="stock-catalog-list">
            {catalog.map((article) => (
              <label key={article}>
                <input
                  type="checkbox"
                  checked={picked.has(article)}
                  onChange={(event) => {
                    const next = new Set(picked);
                    if (event.target.checked) next.add(article);
                    else next.delete(article);
                    setPicked(next);
                  }}
                />
                {article}
              </label>
            ))}
          </div>
          <div className="stock-catalog-actions">
            <button
              type="button"
              className="clay-btn clay-btn-secondary"
              disabled={busy || picked.size === catalog.length}
              onClick={() => setPicked(new Set(catalog))}
            >
              Выделить все
            </button>
            <button
              type="button"
              className="clay-btn clay-btn-secondary"
              disabled={busy || picked.size === 0}
              onClick={() => setPicked(new Set())}
            >
              Снять выделение
            </button>
            <button
              type="button"
              className="clay-btn"
              disabled={busy || picked.size === 0}
              onClick={() =>
                void run(async () => {
                  await stockSyncApi.addCatalog([...picked]);
                  setCatalog(null);
                })
              }
            >
              Добавить выбранные
            </button>
          </div>
        </section>
      )}

      <section className="section clay-card orders-table-wrap">
        <table className="orders-table stock-sync-table">
          <colgroup>
            <col className="stock-col-article" />
            <col className="stock-col-qty" />
            <col className="stock-col-num" />
            <col className="stock-col-qty" />
            <col className="stock-col-num" />
            <col className="stock-col-store" />
            <col className="stock-col-store" />
            <col className="stock-col-action" />
          </colgroup>
          <thead>
            <tr>
              <th>Артикул</th>
              <th>Физ</th>
              <th>Резерв</th>
              <th>Запас</th>
              <th>На МП</th>
              {storeGroups.map((group) => (
                <th key={group.storeId}>{group.label}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.map((item) => (
              <tr key={item.article} className={item.oversell ? 'is-oversell' : item.published === 0 ? 'is-zero' : ''}>
                <td>
                  <div className="stock-article">
                    <span>{item.article}</span>
                    <CopyArticleButton article={item.article} />
                  </div>
                  <small className="stock-counted">{formatCounted(item.countedAt)}</small>
                </td>
                <td>
                  <input
                    className="clay-input stock-qty"
                    type="number"
                    min={0}
                    defaultValue={item.countedAt ? item.onHand : ''}
                    key={`${item.article}-${item.onHand}-${item.countedAt}`}
                    onBlur={(event) => saveQty(item, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
                      if (event.key === 'Escape') (event.target as HTMLInputElement).value = String(item.onHand);
                    }}
                  />
                </td>
                <td>{item.reserved}</td>
                <td>
                  <input
                    className="clay-input stock-qty"
                    type="number"
                    min={0}
                    placeholder={String(overview?.settings.defaultBuffer ?? 0)}
                    defaultValue={item.buffer ?? ''}
                    key={`${item.article}-buf-${item.buffer}`}
                    onBlur={(event) => saveBuffer(item, event.target.value)}
                  />
                </td>
                <td>
                  <strong>{item.published ?? '—'}</strong>
                </td>
                {storeGroups.map((group) => (
                  <td key={group.storeId}>
                    <div className="stock-store-channels">
                      {group.channels.map((meta) => {
                        const channel = item.channels.find((row) => row.channelId === meta.id);
                        if (!channel) return <span key={meta.id}>—</span>;
                        return (
                          <StockChannelToggle
                            key={meta.id}
                            item={item}
                            channel={channel}
                            meta={meta}
                            label={marketplaceShortLabel(meta.marketplace)}
                            publishEnabled={overview?.settings.publishEnabled ?? false}
                            onToggle={(enabled) =>
                              void run(async () => {
                                await stockSyncApi.setChannel(item.article, meta.id as StockChannelId, enabled);
                              })
                            }
                          />
                        );
                      })}
                    </div>
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="stock-delete-btn"
                    aria-label={`Удалить артикул ${item.article}`}
                    title="Удалить артикул"
                    onClick={() => {
                      if (!window.confirm(`Точно удалить артикул ${item.article}? Остаток на маркетплейсах не изменится.`)) return;
                      void run(async () => {
                        await stockSyncApi.deleteItem(item.article);
                      });
                    }}
                  >
                    <TrashIcon />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <StockSyncJournal journal={journal} />

      {excelOpen && (
        <StockExcelDialog
          file={excel}
          busy={busy}
          onFile={setExcel}
          onClose={closeExcel}
          onUpload={() =>
            void run(async () => {
              if (!excel) return;
              const fromId = overview?.lastRun?.id ?? 0;
              const result = await stockSyncApi.uploadExcel(excel);
              closeExcel();
              watchCycle(fromId);
              showNotice(`Обновлено ${result.updated}, новых ${result.created}`);
            })
          }
        />
      )}
    </div>
  );
}

function RefreshIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M13.2 8A5.2 5.2 0 1 1 11.4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M11.2 2.4v2.8H8.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3.5 4.5h9M6.5 4.5V3.4A.9.9 0 0 1 7.4 2.5h1.2a.9.9 0 0 1 .9.9v1.1M5 4.5l.5 8.1a1 1 0 0 0 1 .9h3a1 1 0 0 0 1-.9L11 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
