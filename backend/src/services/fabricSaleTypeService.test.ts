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

test('parseFabricLengthMeters: MCFS (микрофибра страйп) как у PST', () => {
  assert.equal(parseFabricLengthMeters('LT-240105-MCFS-8-1x1orange'), 8);
  assert.equal(parseFabricLengthMeters('LT-240105-MCFS-50-rollname'), 50);
});

test('classifyFabricSaleType: LT MCFS отрез и рулон', () => {
  assert.equal(classifyFabricSaleType('LT-240105-MCFS-8-1x1orange'), 'cut');
  assert.equal(classifyFabricSaleType('LT-240105-MCFS-50-rollname'), 'roll');
});

test('classifyFabricSaleType: CHN FLS отрез и рулон', () => {
  assert.equal(classifyFabricSaleType('CHN-150230-FLS-8-black'), 'cut');
  assert.equal(classifyFabricSaleType('CHN-150230-FLS-50-black'), 'roll');
});
