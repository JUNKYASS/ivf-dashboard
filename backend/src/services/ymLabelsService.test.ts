import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildYmBoxCaptions,
  buildYmOrderCaption,
  expandCaptionsForOrders,
  isYmReportFailed,
  isYmReportReady,
} from './ymLabelsService';

const SPLIT_ORDER_ITEMS = [
  { id: 1253111470, offerId: 'PC-OZN-SET2-7070-byaz-romantikapudroviy', count: 1 },
  { id: 1253111471, offerId: 'SHF-OZN-180200-byaz-romantikapudroviy', count: 1 },
];

test('buildYmOrderCaption formats single and multi items', () => {
  assert.equal(
    buildYmOrderCaption([{ offerId: 'GT-220120-BZ-8-LineBlue', count: 1 }]),
    'GT-220120-BZ-8-LineBlue',
  );
  assert.equal(
    buildYmOrderCaption([
      { offerId: 'ART-A', count: 2 },
      { offerId: 'ART-B', count: 1 },
    ]),
    'ART-A x2, ART-B',
  );
});

test('buildYmBoxCaptions: single box keeps whole order caption', () => {
  assert.deepEqual(
    buildYmBoxCaptions({
      items: SPLIT_ORDER_ITEMS,
      delivery: {
        boxesLayout: [
          {
            barcode: '64710016832-1',
            items: [
              { id: 1253111470, fullCount: 1 },
              { id: 1253111471, fullCount: 1 },
            ],
          },
        ],
      },
    }),
    ['PC-OZN-SET2-7070-byaz-romantikapudroviy, SHF-OZN-180200-byaz-romantikapudroviy'],
  );
  assert.deepEqual(buildYmBoxCaptions({ items: SPLIT_ORDER_ITEMS, delivery: {} }), [
    'PC-OZN-SET2-7070-byaz-romantikapudroviy, SHF-OZN-180200-byaz-romantikapudroviy',
  ]);
});

test('buildYmBoxCaptions: split order gets own articles per box, ordered by place', () => {
  assert.deepEqual(
    buildYmBoxCaptions({
      items: SPLIT_ORDER_ITEMS,
      delivery: {
        boxesLayout: [
          { barcode: '64710016832-2', items: [{ id: 1253111471, fullCount: 1 }] },
          { barcode: '64710016832-1', items: [{ id: 1253111470, fullCount: 1 }] },
        ],
      },
    }),
    ['PC-OZN-SET2-7070-byaz-romantikapudroviy', 'SHF-OZN-180200-byaz-romantikapudroviy'],
  );
});

test('buildYmBoxCaptions: fullCount and partialCount', () => {
  assert.deepEqual(
    buildYmBoxCaptions({
      items: [
        { id: 1, offerId: 'ART-A', count: 2 },
        { id: 2, offerId: 'ART-B', count: 1 },
      ],
      delivery: {
        boxesLayout: [
          { barcode: '1-1', items: [{ id: 1, fullCount: 2 }] },
          { barcode: '1-2', items: [{ id: 2, partialCount: { current: 1, total: 2 } }] },
          { barcode: '1-3', items: [{ id: 2, partialCount: { current: 2, total: 2 } }] },
          { barcode: '1-4', items: [{ id: 999, fullCount: 1 }] },
        ],
      },
    }),
    ['ART-A x2', 'ART-B (1/2)', 'ART-B (2/2)', 'ART-A x2, ART-B'],
  );
});

test('expandCaptionsForOrders concatenates box captions', () => {
  const captions = expandCaptionsForOrders([
    { orderId: 1, campaignId: 10, primaryArticle: 'ART-A', boxCaptions: ['ART-A', 'ART-C'] },
    { orderId: 2, campaignId: 10, primaryArticle: 'ART-B', boxCaptions: ['ART-B'] },
  ]);
  assert.deepEqual(captions, ['ART-A', 'ART-C', 'ART-B']);
});

test('isYmReportReady and isYmReportFailed', () => {
  assert.equal(isYmReportReady('DONE'), true);
  assert.equal(isYmReportReady('PROCESSING'), false);
  assert.equal(isYmReportFailed('FAILED'), true);
  assert.equal(isYmReportFailed('NO_DATA'), true);
  assert.equal(isYmReportFailed('PENDING'), false);
});
