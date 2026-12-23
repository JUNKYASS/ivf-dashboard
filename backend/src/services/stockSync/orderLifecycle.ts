import type { OrderState } from './types';

export type ShipmentDecision = 'decrement' | 'mark_applied' | 'noop';

/**
 * Списывать физический остаток только если товар ушёл после пересчёта.
 * Уже отгруженное до counted_at пересчёт не видел — помечаем учтённым без списания.
 */
export function decideShipment(input: {
  previousState: OrderState | null;
  nextState: OrderState;
  shipmentApplied: boolean;
  createdAtMp: Date | null;
  countedAt: Date | null;
}): ShipmentDecision {
  if (input.shipmentApplied || input.nextState !== 'shipped') return 'noop';
  if (!input.countedAt) return 'mark_applied';

  const firstSeenShipped = input.previousState !== 'active' && input.previousState !== 'shipped';
  if (firstSeenShipped) {
    if (input.createdAtMp && input.createdAtMp.getTime() > input.countedAt.getTime()) {
      return 'decrement';
    }
    return 'mark_applied';
  }

  return 'decrement';
}
