import assert from 'node:assert/strict';
import test from 'node:test';
import { sortCatalogArticles } from './stockCatalogSort';

test('артикулы каталога идут по алфавиту', () => {
  assert.deepEqual(
    sortCatalogArticles(['SHF-90200-PSP9', 'DC-145210-byaz-letniysad', 'PC-7070', 'DC-145210-PSP14']),
    ['DC-145210-byaz-letniysad', 'DC-145210-PSP14', 'PC-7070', 'SHF-90200-PSP9'],
  );
});
