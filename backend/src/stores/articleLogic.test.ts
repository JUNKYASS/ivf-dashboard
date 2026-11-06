import assert from 'node:assert/strict';
import test from 'node:test';
import { toLogicalMarketplaceArticle } from './articleLogic';
import { getArticlePrefix } from '../services/mappingLookupService';

test('toLogicalMarketplaceArticle strips TK prefix', () => {
  assert.equal(toLogicalMarketplaceArticle('2GT-BYAZ-220-120', 'tk'), 'GT-BYAZ-220-120');
  assert.equal(toLogicalMarketplaceArticle('GT-BYAZ-220-120', 'ivf'), 'GT-BYAZ-220-120');
});

test('TK logical article resolves supplier prefix GT', () => {
  const logical = toLogicalMarketplaceArticle('2GT-BYAZ-220-120', 'tk');
  assert.equal(getArticlePrefix(logical), 'GT');
});
