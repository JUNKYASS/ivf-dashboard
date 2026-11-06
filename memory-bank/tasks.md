# Active Task: multi-store cabinets (IVF + ТК)

**ID:** `multi-store-ivf-tk`  
**Complexity:** Level 3  
**Status:** Build complete → **Reflection complete** → `/archive`  
**Code:** implemented (+ post-reflect: IVF download panel, migration EBUSY)

---

## Goal

Один деплой, два кабинета **IVANOVOFABRIC (IVF)** и **ТВОЙКРОЙ (ТК)**. Артикулы ТК = префикс `2` в начале строки (`GT-…` → `2GT-…`). ТК сейчас только Ozon; WB/YM — позже. Третий кабинет = запись в реестре + каталог storage.

---

## Locked product decisions

| # | Тема | Решение |
|---|------|---------|
| 1 | Фильтр кабинета на заказах | **Radio-like:** обе кнопки выключены → **все** заказы; включена **ровно одна** → только этот кабинет; **две одновременно нельзя**; при активной одной вторая **disabled**; повторный клик по активной → снова «все» (обе выкл.) |
| 2 | Склад | **Ozon-остатки (парсер):** разный идентификатор склада в 1-й колонке xlsx. **Заказы:** один физический склад — **один** `warehouse-stock.xlsx`, toggle «Учитывать остатки нашего склада» **общий** |
| 3 | Префикс артикула | Только начало строки МП-артикула (`2GT-…`) |
| 4 | MPSTATS | Редактируемое поле только в accordion **IVF**; в **ТК** disabled + hint |
| 5 | Mapping ТК | **Авто при миграции:** копия IVF mapping, col0 (артикул МП) + `2`; supplier/прочие колонки без изменений; дальше правят вручную (баркоды WB и т.д.) |
| 6 | Стикеры | Различие кабинета: линия над логотипом (band) — **IVF сплошная**, **ТК пунктирная**; Ozon/WB (`drawArticleBand`). YM: аналог — **вертикальная** граница band (`drawArticleSideBand`) пунктиром для ТК |

### Ozon warehouse IDs (parser output col1)

| Store | Значение `Название склада (идентификатор склада)` |
|-------|---------------------------------------------------|
| IVF | `СЦ (Коляново) (1020002072018000)` — текущий `WAREHOUSE_ID` |
| ТК | `Станкостроителей 1 (1020005036317290)` |

WB-выгрузка парсера: без смены склада (баркоды из mapping кабинета).

---

## Store registry (расширенный)

```ts
export type StoreId = 'ivf' | 'tk';

export type StoreDefinition = {
  id: StoreId;
  name: string;              // IVANOVOFABRIC | ТВОЙКРОЙ
  shortLabel: string;        // IVF | ТК
  marketplaceArticlePrefix: string;  // '' | '2'
  ozonStockWarehouseId: string;    // см. таблицу выше
  labelBandLineStyle: 'solid' | 'dashed';
};
```

Файлы: `backend/src/stores/registry.ts`, `frontend/src/stores/registry.ts`.

---

## Storage layout

```
storage/
  warehouse-stock.xlsx              # общий (заказы)
  warehouse-stock.meta.json
  stores/
    ivf/
      mapping.xlsx
      output/ozon-stocks.xlsx, wb-stocks.xlsx
      printed-labels.json
      wb-titles-cache.json, ozon-product-cache.json, ym-product-cache.json
    tk/
      mapping.xlsx                  # seed из ivf + prefix col0
      output/...
      ...
config/
  settings.json                   # v2
```

### settings.json v2 (структура)

```json
{
  "version": 2,
  "warehouseStockEnabled": false,
  "texdesignUrl": "...",
  "texdesignEnabled": true,
  "stores": {
    "ivf": { "thresholds": {}, "mappingFile": {}, "outputGeneratedAt": {}, "hasOutput": {} },
    "tk": { ... }
  }
}
```

- **Texdesign URL/enabled** — глобально (один поставщик, UI на ParserPage как сейчас).
- **thresholds, mapping meta, hasOutput/outputGeneratedAt** — per store.

### Migration v1→v2 (в `initStorage`)

1. Перенести `storage/mapping.xlsx`, `output/*`, caches, `printed-labels.json` → `stores/ivf/`.
2. Сгенерировать `stores/tk/mapping.xlsx` из ivf: все листы `MAPPING_SHEETS`, ячейка `[row][0]` если не пустая → `'2' + value` (trim); не дублировать если уже с `2`.
3. `settings.json`: ivf ← текущий config; tk ← defaults thresholds + пустой mapping meta до seed.
4. `.env`: существующие `OZON_*`, `WB_*`, `YM_*`, `MPSTATS_*` → **IVF**; добавить `TK_OZON_CLIENT_ID`, `TK_OZON_API_KEY` (пустые до ввода в UI).

---

## Backend patterns

| Concern | Подход |
|---------|--------|
| Paths | `storePaths(storeId).mapping`, `.ozonOutput`, `.printedLabels`, … |
| Config | `readStoreSettings(storeId)`, `readGlobalSettings()` |
| Credentials | `getStoreCredentials(storeId)` из env с префиксом `TK_` / default ivf |
| Mapping index | `buildMappingIndex(storeId)` |
| Ozon rows | `toOzonRows(data, ozonStockWarehouseId)` — warehouse из registry |
| Classification | `toLogicalMarketplaceArticle(article, store)` перед prefix/supplier/fabric |
| Warehouse stock в заказах | lookup по **logical** артикулу (общий xlsx в терминах IVF-артикулов) |
| Printed labels | namespace per `storeId` в JSON или отдельные файлы |
| Stickers PDF | `LabelBandStyle` в `appendPdfSource` / `appendPngSource` / `appendYmPdfSource` |

---

## API (целевой контракт)

| Method | Path | Body / query |
|--------|------|----------------|
| GET | `/api/config` | global + `stores: Record<StoreId, PublicStoreConfig>` |
| POST | `/api/config/stores/:storeId/mapping` | multipart |
| POST | `/api/config/stores/:storeId/thresholds` | `{ key, threshold, remain }` |
| POST | `/api/config/warehouse-stock-enabled` | global |
| POST | `/api/config/texdesign-*` | global |
| POST | `/api/config/stores/:storeId/marketplace-api` | credentials; mpstats игнор/403 для tk |
| GET | `/api/config/marketplace-api` | nested by store + global mpstats mask on ivf |
| POST | `/api/generate?storeId=` | те же files |
| GET | `/api/download/:storeId/ozon` \| `wb` | |
| POST | `/api/marketplace/orders/fetch` | все stores; строки с `storeId` |
| POST | `/api/marketplace/stickers` | `{ marketplace, scope, storeId?: StoreId \| 'all' }` |
| POST | `/api/marketplace/stores/:storeId/wb-titles/sync` | … |
| GET/POST | `/api/marketplace/warehouse-stock` | **без storeId** (global) |

Временные aliases старых URL → `ivf`, удалить после фронта.

---

## UI by page

### Parser

- Без изменений карточек поставщиков / texdesign.
- Две кнопки: **Сгенерировать IVF** / **Сгенерировать ТК**.
- Download-панель: статус и ссылки **per store** (отдельные timestamps).

### Orders

- «Получить заказы» — все кабинеты параллельно.
- **Cabinet filter** (над fabric/supplier): кнопки **IVF** | **ТК**; state `null \| 'ivf' \| 'tk'`; см. locked decision #1.
- Статусы: `Ozon (IVF)`, `Ozon (ТК)`, …
- Badge `IVF`/`ТК` на строках при режиме «все» или всегда (мелко).

### Stickers

- Верх: **Все кабинеты** — по каждому MP кнопки all/unprinted (merge PDF, порядок: IVF→TK или по sort registry).
- Ниже: секции **IVF** / **ТК** × MP (скрыть MP без ключей).
- Pass `labelBandLineStyle` / `storeId` в backend.

### Reviews

- Подпись: только **IVF**; backend без storeId.

### Settings

- **Вне аккордеонов:** upload warehouse xlsx + toggle «Учитывать остатки…».
- Accordion **IVANOVOFABRIC:** mapping, thresholds, API (+ MPSTATS), cache sync.
- Accordion **ТВОЙКРОЙ:** mapping, thresholds, API (MPSTATS disabled), cache sync.

---

## Implementation phases (build order)

### Phase A — Foundation
- [x] Registry + storePaths + settings v2 + migration + TK mapping seed
- [x] marketplaceEnvService → per-store credentials
- [x] Refactor path constants in types.ts → storePaths

### Phase B — Parser pipeline
- [x] `runGeneration(files, storeId)` + per-store thresholds/mapping/output
- [x] `toOzonRows(..., warehouseId from store)`
- [x] Routes download/generate
- [x] ParserPage two buttons + dual download panel

### Phase C — Settings
- [x] Accordion layout + store-scoped API client methods
- [x] MPSTATS TK disabled state

### Phase D — Orders
- [x] Multi-store fetch + `storeId` on rows
- [x] Logical article in classify + warehouse index
- [x] Cabinet filter component + integrate filters

### Phase E — Stickers
- [x] storeId through labels services
- [x] Dashed line in labelPdfService
- [x] `storeId: 'all'` merge path

### Phase F — Reviews + polish
- [x] ReviewsPage hint
- [ ] Deprecated API aliases kept for compat (can remove later)
- [ ] Manual QA on prod data

---

## Tests

- [ ] `toLogicalMarketplaceArticle` + classify `2GT-…` → galtex
- [ ] Mapping seed: col0 prefixed, col1 supplier unchanged
- [ ] `toOzonRows` TK warehouse string exact match
- [ ] Orders filter state machine (null / ivf / tk, mutual exclusion)
- [ ] Warehouse stock: TK order line deducts same stock as IVF twin
- [ ] labelPdfService: dashed vs solid line (mock page ops count)
- [ ] Migration idempotent on second boot

---

## Risks & notes

- **TK WB mapping:** баркоды в mapping ТК после seed могут совпадать с IVF — перед запуском WB ТК оператор обновит mapping в accordion ТК.
- **Ozon product cache / images:** per store; заказы ТК тянут картинки из tk cache.
- **Имена «склад раздельный»** — только Ozon col warehouse в парсере, не второй warehouse-stock файл.

---

## Creative

Нет блокеров — все UX решения зафиксированы. Стикер dash: параметры (dash length/gap) подобрать в build, визуально «незначительно».

---

## Reflection

- [x] `memory-bank/reflection/reflection-multi-store-ivf-tk.md`
- [x] Parser IVF: панель скачивания по `hasOutput`, не только `files`
- [x] Migration: EBUSY → copy; legacy mapping → ivf sync

## Next

`/archive`
