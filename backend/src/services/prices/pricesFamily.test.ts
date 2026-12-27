import assert from 'node:assert/strict';
import test from 'node:test';
import {
  displayFamilyKey,
  parseFamilyKey,
  TK_OZON_SEED_FAMILIES,
} from './pricesFamily';

test('GT / TT / LT и префикс ТК дают один ключ', () => {
  assert.equal(parseFamilyKey('2GT-220120-BZ-33-WesternOrange'), 'GT-220120-BZ-33');
  assert.equal(parseFamilyKey('GT-220120-BZ-33'), 'GT-220120-BZ-33');
  assert.equal(parseFamilyKey('2TT-220120-M-BZ-6-indigo'), 'TT-220120-M-BZ-6');
  assert.equal(parseFamilyKey('2LT-240105-MCFS-1-1x1'), 'LT-240105-MCFS-1');
  assert.equal(parseFamilyKey('LT-220105-MCFS-12'), 'LT-220105-MCFS-12');
});

test('ZA и кривые артикулы не семейство', () => {
  assert.equal(parseFamilyKey('ZA-BAL'), null);
  assert.equal(parseFamilyKey('2GT-220140-M-BZ-33'), null);
  assert.equal(parseFamilyKey(''), null);
});

test('сид содержит 18 семейств, UI ТК добавляет 2', () => {
  assert.equal(TK_OZON_SEED_FAMILIES.length, 18);
  for (const key of TK_OZON_SEED_FAMILIES) {
    assert.equal(parseFamilyKey(key), key);
    assert.equal(displayFamilyKey(key, '2'), `2${key}`);
  }
  assert.equal(TK_OZON_SEED_FAMILIES.includes('GT-150140-BZ-50' as never), false);
});
