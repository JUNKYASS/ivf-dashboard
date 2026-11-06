import type { StoreId } from '../types';

export type CabinetFilter = StoreId | null;

export function toggleCabinetFilter(current: CabinetFilter, clicked: StoreId): CabinetFilter {
  if (current === clicked) return null;
  return clicked;
}

export function isCabinetFilterDisabled(active: CabinetFilter, button: StoreId): boolean {
  return active !== null && active !== button;
}
