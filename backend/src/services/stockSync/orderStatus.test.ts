import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceOrderState, mapOzonPostingStatus, mapWbOrderStatus, mapYmOrderStatus } from './orderStatus';
import { decideShipment } from './orderLifecycle';

test('ozon awaiting stays reserved, delivering is shipped', () => {
  assert.equal(mapOzonPostingStatus('awaiting_packaging', false).state, 'active');
  assert.equal(mapOzonPostingStatus('awaiting_deliver', false).state, 'active');
  assert.equal(mapOzonPostingStatus('delivering', false).state, 'shipped');
  assert.equal(mapOzonPostingStatus('cancelled', false).state, 'cancelled');
  assert.equal(mapOzonPostingStatus('cancelled', true).state, 'shipped');
});

test('wb shipment follows wbStatus, complete alone stays reserved', () => {
  assert.equal(mapWbOrderStatus('complete', 'waiting').state, 'active');
  assert.equal(mapWbOrderStatus('complete', 'sorted').state, 'shipped');
  assert.equal(mapWbOrderStatus('cancel', 'canceled').state, 'cancelled');
  assert.equal(mapWbOrderStatus('new', 'declined_by_client').state, 'cancelled');
  assert.equal(mapWbOrderStatus('complete', 'canceled_by_client', 'shipped').state, 'shipped');
});

test('ym processing shipped and delivery count as shipped', () => {
  assert.equal(mapYmOrderStatus('PROCESSING', 'STARTED').state, 'active');
  assert.equal(mapYmOrderStatus('PROCESSING', 'SHIPPED').state, 'shipped');
  assert.equal(mapYmOrderStatus('DELIVERY', 'DELIVERY_SERVICE_RECEIVED').state, 'shipped');
  assert.equal(mapYmOrderStatus('CANCELLED', 'USER_CHANGED_MIND').state, 'cancelled');
});

test('order state does not roll back', () => {
  assert.equal(advanceOrderState('shipped', 'active'), 'shipped');
  assert.equal(advanceOrderState('cancelled', 'active'), 'cancelled');
  assert.equal(advanceOrderState('active', 'shipped'), 'shipped');
});

test('shipment decrements only after recount', () => {
  const countedAt = new Date('2026-12-20T10:00:00Z');
  assert.equal(
    decideShipment({
      previousState: 'active',
      nextState: 'shipped',
      shipmentApplied: false,
      createdAtMp: new Date('2026-12-19T10:00:00Z'),
      countedAt,
    }),
    'decrement',
  );
  assert.equal(
    decideShipment({
      previousState: null,
      nextState: 'shipped',
      shipmentApplied: false,
      createdAtMp: new Date('2026-12-19T10:00:00Z'),
      countedAt,
    }),
    'mark_applied',
  );
  assert.equal(
    decideShipment({
      previousState: null,
      nextState: 'shipped',
      shipmentApplied: false,
      createdAtMp: new Date('2026-12-20T11:00:00Z'),
      countedAt,
    }),
    'decrement',
  );
  assert.equal(
    decideShipment({
      previousState: 'active',
      nextState: 'shipped',
      shipmentApplied: true,
      createdAtMp: countedAt,
      countedAt,
    }),
    'noop',
  );
});
