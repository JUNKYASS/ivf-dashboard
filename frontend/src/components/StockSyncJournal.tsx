import { CollapsibleSection } from './CollapsibleSection';
import type { StockSyncJournal as Journal, StockSyncRun } from '../types';

function formatTime(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('ru-RU');
}

function runChannels(run: StockSyncRun): string {
  const summary = run.summary as {
    dryRun?: boolean;
    channels?: Array<{ channelId: string; orders: number; pushed: number; errors: number; error?: string }>;
  } | null;
  if (!summary?.channels) return run.status;
  const dry = summary.dryRun ? 'проверка · ' : '';
  return (
    dry +
    summary.channels
      .map((channel) => `${channel.channelId}: зак. ${channel.orders}, пуш ${channel.pushed}, ош. ${channel.errors}`)
      .join(' · ')
  );
}

export function StockSyncJournal({ journal }: { journal: Journal | null }) {
  return (
    <CollapsibleSection title="Журнал" summary="Синхронизации и движения остатка">
      {!journal ? (
        <p className="section-hint">Журнал ещё не загружен</p>
      ) : (
        <div className="stock-journal">
          <h3>Синхронизации</h3>
          <ul>
            {journal.runs.map((run) => (
              <li key={run.id}>
                <strong>{formatTime(run.startedAt)}</strong> · {run.trigger} · {run.status}
                <div className="stock-journal-detail">{runChannels(run)}</div>
              </li>
            ))}
          </ul>
          <h3>Движения</h3>
          <ul>
            {journal.movements.map((row) => (
              <li key={row.id}>
                {formatTime(row.createdAt)} · {row.article} · {row.delta > 0 ? `+${row.delta}` : row.delta} → {row.onHandAfter}{' '}
                · {row.reason}
                {row.ref ? ` · ${row.ref}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
    </CollapsibleSection>
  );
}
