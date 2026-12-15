import test from 'node:test';
import assert from 'node:assert/strict';
import { readActionPage } from './ozonActionsSnapshot';

test('readActionPage prefers root products then result', () => {
  assert.deepEqual(
    readActionPage({ products: [{ id: 1 }], last_id: 'a' }),
    { products: [{ id: 1 }], lastId: 'a' },
  );
  assert.deepEqual(
    readActionPage({ result: { products: [{ id: 2 }], last_id: 7 } }),
    { products: [{ id: 2 }], lastId: '7' },
  );
});