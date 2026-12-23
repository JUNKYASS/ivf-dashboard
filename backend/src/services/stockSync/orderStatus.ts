import type { OrderState } from './types';

export type StatusMapping = {
  state: OrderState;
  warning?: string;
};

const OZON_ACTIVE = new Set([
  'awaiting_registration',
  'acceptance_in_progress',
  'awaiting_approve',
  'awaiting_packaging',
  'awaiting_deliver',
]);

const OZON_SHIPPED = new Set([
  'delivering',
  'driver_pickup',
  'delivered',
  'sent_by_seller',
  'not_accepted',
]);

const WB_SHIPPED = new Set([
  'sorted',
  'sold',
  'ready_for_pickup',
  'postponed_delivery',
  'canceled_by_client',
  'defect',
]);

const WB_CANCELLED = new Set(['canceled', 'declined_by_client']);

export function mapOzonPostingStatus(
  status: string | undefined,
  cancelledAfterShip: boolean,
): StatusMapping {
  const value = (status ?? '').trim();
  if (value === 'cancelled') {
    if (cancelledAfterShip) {
      return { state: 'shipped', warning: 'Отмена после отгрузки — возврат, остаток не меняем' };
    }
    return { state: 'cancelled' };
  }
  if (OZON_SHIPPED.has(value)) {
    if (value === 'not_accepted') {
      return { state: 'shipped', warning: 'Ozon не принял отправление на сортировке — проверьте возврат вручную' };
    }
    return { state: 'shipped' };
  }
  if (OZON_ACTIVE.has(value) || !value) {
    return value ? { state: 'active' } : { state: 'active', warning: 'Пустой статус Ozon, держим резерв' };
  }
  return { state: 'active', warning: `Неизвестный статус Ozon: ${value}` };
}

export function mapWbOrderStatus(
  supplierStatus: string | undefined,
  wbStatus: string | undefined,
  previousState?: OrderState,
): StatusMapping {
  const supplier = (supplierStatus ?? '').trim();
  const wb = (wbStatus ?? '').trim();

  if (previousState === 'shipped') {
    if (supplier === 'cancel' || WB_CANCELLED.has(wb) || wb === 'canceled_by_client' || wb === 'defect') {
      return { state: 'shipped', warning: 'Отмена WB после отгрузки — возврат, остаток не меняем' };
    }
    return { state: 'shipped' };
  }

  if (WB_SHIPPED.has(wb)) return { state: 'shipped' };

  if (supplier === 'cancel' || WB_CANCELLED.has(wb)) {
    return { state: 'cancelled' };
  }

  if (!supplier && !wb) {
    return { state: 'active', warning: 'Пустой статус WB, держим резерв' };
  }

  if (supplier === 'new' || supplier === 'confirm' || supplier === 'complete' || wb === 'waiting' || !wb) {
    return { state: 'active' };
  }

  return { state: 'active', warning: `Неизвестный статус WB: ${supplier}/${wb}` };
}

export function mapYmOrderStatus(
  status: string | undefined,
  substatus: string | undefined,
  previousState?: OrderState,
): StatusMapping {
  const value = (status ?? '').trim();
  const sub = (substatus ?? '').trim();

  const shipped =
    (value === 'PROCESSING' && sub === 'SHIPPED') ||
    value === 'DELIVERY' ||
    value === 'PICKUP' ||
    value === 'DELIVERED';

  if (previousState === 'shipped') {
    if (value === 'CANCELLED') {
      return { state: 'shipped', warning: 'Отмена ЯМ после отгрузки — возврат, остаток не меняем' };
    }
    return { state: 'shipped' };
  }

  if (shipped) return { state: 'shipped' };
  if (value === 'CANCELLED') return { state: 'cancelled' };

  if (value === 'PROCESSING' || value === 'PENDING' || value === 'UNPAID' || value === 'RESERVED' || !value) {
    return value ? { state: 'active' } : { state: 'active', warning: 'Пустой статус ЯМ, держим резерв' };
  }

  return { state: 'active', warning: `Неизвестный статус ЯМ: ${value}/${sub}` };
}

/** Состояние только вперёд: shipped и cancelled не откатываются. */
export function advanceOrderState(previous: OrderState | null, next: OrderState): OrderState {
  if (!previous) return next;
  if (previous === 'shipped' || previous === 'cancelled') return previous;
  return next;
}
