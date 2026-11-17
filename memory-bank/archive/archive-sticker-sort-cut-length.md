# TASK ARCHIVE: Sticker sort + YM captions per box

## METADATA

| Поле | Значение |
|------|----------|
| **Task ID** | `sticker-sort-cut-length` |
| **Дата** | 2026-11-18 |
| **Сложность** | Level 2 |
| **Статус** | COMPLETED & ARCHIVED |
| **Страница** | `/stickers` (backend only) |

---

## SUMMARY

Печать стикеров WB/Ozon/YM: (A) новый порядок этикеток в PDF; (B) подписи артикулов на band для YM — по составу **грузоместа**, а не дубль всего заказа.

---

## REQUIREMENTS

### Part A — сортировка

1. Отрезы: длина ↑ → поставщик (`ORDER_GROUP_KEYS`) → сырой артикул.
2. Рулоны: длина рулона ↑ → поставщик → артикул.
3. Постельное (SHF, DC, PC): последний сегмент после `-` → размер (5070, 7070, 90200…) → артикул.
4. Артикулы ТК: ведущая `2` игнорируется для ключей сортировки (`2GT-…` ≈ `GT-…`).
5. Единая точка: `sortByProductType` в WB/Ozon/YM labels services.

### Part B — YM split

1. При нескольких грузоместах — на каждой странице PDF только артикулы этой коробки.
2. Одна коробка / пустой layout — все позиции заказа (как раньше).
3. `fullCount`, `partialCount (k/n)` в подписи.
4. Порядок подписей = порядок грузомест (из `barcode` `…-N`).

---

## IMPLEMENTATION

### `stickersSortService.ts`

- `normalizeSortArticle`: `^2(?=[A-Za-z])` strip.
- Tiers: cut → roll → bedding → other (`buildSortKey` + `compareSortKeys`).
- Bedding: suffix = last `-` segment; size = first `\d{4,6}` in middle segments or prefix of last.
- Tie-break: raw trimmed article `localeCompare`.

### `ymLabelsService.ts`

- `YmOrderLabel`: `boxCaptions: string[]` (replaces `caption`, `boxCount`).
- `buildYmBoxCaptions`: map `boxesLayout[].items[].id` → `items[].offerId`; sort boxes by `barcode` place suffix.
- `expandCaptionsForOrders`: flatMap `boxCaptions`.
- Removed: `resolveYmBoxCount`.
- Single-order retry: `appendYmPdfSource(..., order.boxCaptions)`.

### Файлы

| Файл | Изменение |
|------|-----------|
| `backend/src/services/stickersSortService.ts` | новая логика сортировки |
| `backend/src/services/stickersSortService.test.ts` | cut/roll/bedding/2-prefix |
| `backend/src/services/ymLabelsService.ts` | per-box captions |
| `backend/src/services/ymLabelsService.test.ts` | split order, partialCount |

Фронт, `ordersService`, `labelPdfService.mapCaptionsToPages` — без изменений.

---

## TESTING

- `npm test` (backend): 54/54.
- `tsc --noEmit` clean.
- Live probe order `64710016832` (IVF): after user split → 2 boxes in `boxesLayout`; `buildYmBoxCaptions` → `[PC-…7070, SHF-…180200]`; YM PDF `pageCount === 2`.
- `labels/data`: `place` `1/2`, `2/2` aligned with barcodes `-1`, `-2`.

### Open QA

- [ ] Visual: band text on physical label for split order matches single SKU per box.

---

## LESSONS LEARNED

- YM multi-box bug was client-side caption duplication, not YM PDF API.
- `boxesLayout` in existing `getBusinessOrders` response is sufficient; no extra runtime endpoint required for captions.
- Barcode `-N` sort is enough for page alignment until YM changes format; fallback option: `GET …/delivery/labels/data` → `parcelBoxLabels[].place`.
- TK `2` strip in sort only; orders page still uses raw article unless `toLogicalMarketplaceArticle` is wired elsewhere.

---

## REFERENCES

- Reflection: `memory-bank/reflection/reflection-sticker-sort-cut-length.md`
- Related: `archive-stickers-label-generation.md`, `reflection-stickers-yandex-market.md`
- YM Partner API: `delivery.boxesLayout`, `OrderBoxLayoutItemDTO.id` → order `items[].id`

---

## DEFERRED

- Map box order via `parcelBoxLabels` if barcode pattern breaks.
- Shared `normalizeSortArticle` with `stores/articleLogic.ts` if needed outside stickers.