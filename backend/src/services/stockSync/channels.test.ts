import test from 'node:test';
import assert from 'node:assert/strict';
import { STOCK_CHANNELS, toChannelArticle, toPoolArticle } from './channels';

test('six channels cover ivf and tk marketplaces', () => {
  assert.equal(STOCK_CHANNELS.length, 6);
  assert.deepEqual(
    STOCK_CHANNELS.map((channel) => channel.id),
    ['ivf:ozon', 'ivf:wb', 'ivf:ym', 'tk:ozon', 'tk:wb', 'tk:ym'],
  );
});

test('channel article adds TK prefix and pool article strips it', () => {
  assert.equal(toChannelArticle('DC-145210', 'ivf'), 'DC-145210');
  assert.equal(toChannelArticle('DC-145210', 'tk'), '2DC-145210');
  assert.equal(toPoolArticle('2DC-145210', 'tk'), 'DC-145210');
  assert.equal(toPoolArticle('DC-145210', 'ivf'), 'DC-145210');
});
