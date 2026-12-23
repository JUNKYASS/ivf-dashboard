import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogColorName, sortCatalogArticles } from './stockCatalogSort';

test('расцветка — хвост после последнего дефиса', () => {
  assert.equal(catalogColorName('DC-145210-byaz-bananizeleniy'), 'bananizeleniy');
  assert.equal(catalogColorName('DC-145210-PSP14'), 'PSP14');
});

test('артикулы каталога идут по расцветке, одинаковые рядом', () => {
  assert.deepEqual(
    sortCatalogArticles([
      'SHF-90200-bananizeleniy',
      'DC-145210-byaz-letniysad',
      'DC-175210-byaz-bananizeleniy',
      'PC-7070-letniysad',
    ]),
    [
      'DC-175210-byaz-bananizeleniy',
      'SHF-90200-bananizeleniy',
      'DC-145210-byaz-letniysad',
      'PC-7070-letniysad',
    ],
  );
});
