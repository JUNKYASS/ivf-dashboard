import assert from 'node:assert/strict';
import test from 'node:test';
import { formatOrderRowForCopy } from './fabricMaterial';

const supplier = '315 рис. Креатив, 8/5 Вид серо-бежевый, 50 м намот.';

test('плотность 140 и выше помечается ГОСТ', () => {
  const line = formatOrderRowForCopy(
    {
      marketplaceArticle: 'GT-150140-BZ-1',
      supplierArticle: supplier,
      quantity: 1,
    },
    false,
  );

  assert.equal(line.text, `Бязь 150см 140гр ГОСТ / 1 шт / ${supplier}`);
  assert.equal(
    line.html,
    `Бязь 150см 140гр ГОСТ / <span style="font-weight:700">1 шт</span> / ${supplier}`,
  );
});

test('139гр без ГОСТ', () => {
  const line = formatOrderRowForCopy(
    { marketplaceArticle: 'GT-150139-BZ-1', supplierArticle: 'ART', quantity: 2 },
    false,
  );
  assert.equal(line.text, 'Бязь 150см 139гр / 2 шт / ART');
});

test('120гр без ГОСТ', () => {
  const line = formatOrderRowForCopy(
    { marketplaceArticle: 'GT-220120-BZ-1', supplierArticle: 'ART', quantity: 1 },
    false,
  );
  assert.equal(line.text, 'Бязь 220см 120гр / 1 шт / ART');
});

test('оксфорд 230гр ГОСТ', () => {
  const line = formatOrderRowForCopy(
    { marketplaceArticle: 'CHN-150230-OXF600D-10', supplierArticle: 'ART', quantity: 1 },
    false,
  );
  assert.equal(line.text, 'Оксфорд 600D 150см 230гр ГОСТ / 1 шт / ART');
});

test('без ширины и плотности строка прежняя', () => {
  const line = formatOrderRowForCopy(
    { marketplaceArticle: 'GT-BZ-foo', supplierArticle: 'ART', quantity: 3 },
    false,
  );
  assert.equal(line.text, 'ART (Бязь) Кол-во: 3шт');
});

test('копирование артикула маркетплейса не добавляет ГОСТ', () => {
  const line = formatOrderRowForCopy(
    { marketplaceArticle: 'GT-150140-BZ-1', supplierArticle: 'ART', quantity: 1 },
    true,
  );
  assert.equal(line.text, 'GT-150140-BZ-1 / 1 шт');
});
