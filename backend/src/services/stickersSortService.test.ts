import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveStickerGroupKey, sortByProductType } from './stickersSortService';

function sortArticles(articles: string[]): string[] {
  return sortByProductType(articles, (article) => article);
}

test('resolveStickerGroupKey: supplier prefix and bedding', () => {
  assert.equal(resolveStickerGroupKey('LT-240105-PST-1-1x1orange'), 'lakitex');
  assert.equal(resolveStickerGroupKey('GT-220120-BZ-33-Aquarelle'), 'galtex');
  assert.equal(resolveStickerGroupKey('SHF-123'), 'bedding');
  assert.equal(resolveStickerGroupKey('UNKNOWN-1'), 'unmapped');
});

test('sortByProductType: cuts by length asc, then supplier', () => {
  assert.deepEqual(
    sortArticles([
      'LT-240105-PST-3-a',
      'LT-240105-PST-1-a',
      'GT-220120-BZ-3-a',
      'TD-150165-VFP-065-a',
      'GT-220120-BZ-15-a',
    ]),
    [
      'TD-150165-VFP-065-a',
      'LT-240105-PST-1-a',
      'GT-220120-BZ-3-a',
      'LT-240105-PST-3-a',
      'GT-220120-BZ-15-a',
    ],
  );
});

test('sortByProductType: cuts, then rolls, then bedding, then unmapped', () => {
  assert.deepEqual(
    sortArticles([
      'UNKNOWN-1',
      'SHF-WB-90200-PSP18',
      'LT-240105-PST-50-roll',
      'GT-220120-BZ-33-roll',
      'LT-240105-PST-2-cut',
    ]),
    [
      'LT-240105-PST-2-cut',
      'GT-220120-BZ-33-roll',
      'LT-240105-PST-50-roll',
      'SHF-WB-90200-PSP18',
      'UNKNOWN-1',
    ],
  );
});

test('sortByProductType: TK prefix 2 is ignored', () => {
  assert.deepEqual(
    sortArticles(['LT-240105-PST-1-a', '2GT-220120-BZ-1-b', 'GT-220120-BZ-1-a', '2SHF-WB-90200-X']),
    ['2GT-220120-BZ-1-b', 'GT-220120-BZ-1-a', 'LT-240105-PST-1-a', '2SHF-WB-90200-X'],
  );
});

test('sortByProductType: bedding by last segment, then size asc', () => {
  assert.deepEqual(
    sortArticles([
      'SHF-WB-120200-PSP18',
      'PC-WB-SET2-7070-PSP18',
      'SHF-WB-90200-PSP18',
      'PC-WB-SET2-5070-PSP18',
      'SHF-WB-160200PSP1',
      'DC-WB-145210-ABC',
    ]),
    [
      'SHF-WB-160200PSP1',
      'DC-WB-145210-ABC',
      'PC-WB-SET2-5070-PSP18',
      'PC-WB-SET2-7070-PSP18',
      'SHF-WB-90200-PSP18',
      'SHF-WB-120200-PSP18',
    ],
  );
});
