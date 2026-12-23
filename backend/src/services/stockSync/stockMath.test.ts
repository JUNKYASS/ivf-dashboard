import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveBuffer, publishedQty } from './stockMath';

test('published qty subtracts reserve and buffer and never goes negative', () => {
  assert.equal(publishedQty(10, 2, 1), 7);
  assert.equal(publishedQty(3, 4, 0), 0);
  assert.equal(publishedQty(5, 0, 0), 5);
});

test('item buffer overrides global buffer', () => {
  assert.equal(effectiveBuffer(null, 2), 2);
  assert.equal(effectiveBuffer(0, 2), 0);
  assert.equal(effectiveBuffer(4, 2), 4);
});
