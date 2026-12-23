import type { StockSyncChannelMeta, StockSyncItem, StockSyncItemChannel } from '../types';
import { stockChannelCell } from '../utils/stockChannelCell';

type Props = {
  item: StockSyncItem;
  channel: StockSyncItemChannel;
  meta: StockSyncChannelMeta | undefined;
  label?: string;
  publishEnabled: boolean;
  onToggle: (enabled: boolean) => void;
};

export function StockChannelToggle({ item, channel, meta, label, publishEnabled, onToggle }: Props) {
  const view = stockChannelCell(item, channel, meta, publishEnabled);
  const disabled = view.kind === 'miss' || view.kind === 'lock';

  return (
    <label className={`toggle-field stock-channel-cell is-${view.kind}`} title={view.title}>
      {label ? <span className="stock-channel-name">{label}</span> : null}
      <input
        className="toggle-input"
        type="checkbox"
        checked={channel.enabled}
        disabled={disabled}
        onChange={(event) => onToggle(event.target.checked)}
      />
      <span className="toggle-switch" aria-hidden />
      <span>{view.text}</span>
    </label>
  );
}
