import assert from 'node:assert/strict';
import test from 'node:test';
import { displayFamilyKey, parseFamilyKey } from './pricesFamily';

test('префикс ТК не плодит второе семейство', () => {
  assert.equal(parseFamilyKey('2GT-220120-BZ-33'), 'GT-220120-BZ-33');
  assert.equal(parseFamilyKey('GT-220120-BZ-33'), 'GT-220120-BZ-33');
  assert.equal(displayFamilyKey('GT-220120-BZ-33', '2'), '2GT-220120-BZ-33');
});
