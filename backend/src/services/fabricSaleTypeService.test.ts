import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyFabricSaleType, parseFabricLengthMeters } from './fabricSaleTypeService';

test('parseFabricLengthMeters: leading zero is sub-meter (065 → 0.65)', () => {
  assert.equal(parseFabricLengthMeters('TD-150165-VFP-065-Elochka1'), 0.65);
});

test('parseFabricLengthMeters: plain length stays meters', () => {
  assert.equal(parseFabricLengthMeters('GT-220120-BZ-33-JungleTurqGreen'), 33);
});

test('classifyFabricSaleType: 065 segment is cut', () => {
  assert.equal(classifyFabricSaleType('TD-150165-VFP-065-Elochka1'), 'cut');
});

test('classifyFabricSaleType: 33 m roll', () => {
  assert.equal(classifyFabricSaleType('GT-220120-BZ-33-JungleTurqGreen'), 'roll');
});
