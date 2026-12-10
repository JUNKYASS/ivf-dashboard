import assert from 'node:assert/strict';
import test from 'node:test';
import { formatSupplierArticleForCopy } from './fabricMaterial';

test('плотность 140 и выше помечается ГОСТ', () => {
  assert.equal(
    formatSupplierArticleForCopy('GT-150140-BZ-1', 'ART', 1),
    'Бязь 150см 140гр ГОСТ / 1 шт / ART',
  );
  assert.equal(
    formatSupplierArticleForCopy('CHN-150230-OXF600D-10', 'ART', 1),
    'Оксфорд 600D 150см 230гр ГОСТ / 1 шт / ART',
  );
});

test('плотность ниже 140 без ГОСТ', () => {
  assert.equal(
    formatSupplierArticleForCopy('GT-150139-BZ-1', 'ART', 2),
    'Бязь 150см 139гр / 2 шт / ART',
  );
  assert.equal(
    formatSupplierArticleForCopy('GT-220120-BZ-1', 'ART', 1),
    'Бязь 220см 120гр / 1 шт / ART',
  );
});

test('без ширины и плотности строка прежняя', () => {
  assert.equal(formatSupplierArticleForCopy('GT-BZ-foo', 'ART', 3), 'ART (Бязь) Кол-во: 3шт');
  assert.equal(formatSupplierArticleForCopy('UNKNOWN-1', 'ART', 1), 'ART Кол-во: 1шт');
});
