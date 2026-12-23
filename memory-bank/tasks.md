# Task: Централизованные остатки на 6 витрин

**Task ID:** `stock-sync-central`  
**Сложность:** Level 4 · Complex System  
**Статус:** VAN ✅ · PLAN ✅ · CREATIVE ✅ · VAN QA ✅ · BUILD ✅ · REFLECT ✅ · UI-правки: CREATIVE ✅ · BUILD ✅  
**Рефлексия:** `memory-bank/reflection/reflection-stock-sync-central.md`  
**Дизайн:** `memory-bank/creative/creative-stock-sync-central.md`

## Решения CREATIVE (приоритет над черновиками ниже)

- **Артикулы на Ozon/WB/ЯМ унифицирует пользователь** → ключ пула = `toLogicalMarketplaceArticle()` (только префикс ТК `2`). Без `mp_article_override`, без снятия маркеров `OZN/WB`, `card_status ∈ ok|missing`.
- Резолв карточек — при добавлении, по кнопке и раз в 6 ч (не каждый цикл).
- Статусы: Ozon `awaiting_*`/`acceptance_in_progress` = резерв; `delivering|driver_pickup|delivered|sent_by_seller|not_accepted` = отгружен. WB отгрузка по `wbStatus` (не `complete` — откатывается). ЯМ `PROCESSING/SHIPPED|DELIVERY|PICKUP|DELIVERED` = отгружен. Отмена после отгрузки = возврат, остаток не трогаем.
- Baseline при вводе остатка: ingest → уже отгруженные помечаются applied без списания; впервые увиденные отгруженными списываются только если `created_at_mp > counted_at`.
- Архитектура: in-process планировщик + `pg_try_advisory_lock`, nudge с debounce 35 с, адаптеры за `StockChannelAdapter`.
- **`publish_enabled=false` по умолчанию** — dry-run до ручного включения в настройках.
- Вебхуки только nudge, тело не используется как данные; секрет в пути.
- UI: плотная таблица, 6 мини-ячеек витрин (toggle + последний пуш/ошибка/нет карточки), inline Физ/Запас, chips «Проблемы/Ноль/Перепродажа», журнал; блок настроек в `SettingsPage`.
- UI-правки 20.12: поля через `clay-input`; витрины двумя колонками IVF и ТК; иконка копирования артикула; Excel в попапе по кнопке. Документ: `memory-bank/creative/creative-stock-sync-central.md`.
- BUILD UI 20.12: `StockSyncPage`, `StockSyncSettingsBlock`, `CopyArticleButton`, `StockExcelDialog`, `stockChannelGroups`. Тест группировки 2/2, `tsc` frontend ✅. В браузере: поля, колонки IVF/ТК, копирование, попап Excel, настройки. Публикация и авто не трогались.
- BUILD UI 20.12: в колонках IVF и ТК витрины Ozon, WB, ЯМ стоят столбиком.
- BUILD UI 20.12: в шапке только IVF и ТК; удаление — иконка. Массовое включение витрины с шапки убрано вместе с подписями.
- BUILD UI 20.12: обновление карточек — иконка с попапом; удаление с confirm; витрины — компактные тоглы; добавление артикула в аккордеоне; Excel или каталог на отдельной строке.
- BUILD UI 20.12: «Загрузить Excel» и «Подтянуть из каталогов» внутри аккордеона. После загрузки страницы аккордеон закрыт.
- BUILD UI 20.12: подпись пересчёта вторичным цветом; блок «Добавить артикул» на фоне fill, отступ снизу 16px.
- BUILD UI 20.12: «Синхронизировать сейчас» показывает отсчёт и «Идёт цикл», после dry-run пишет, как включить публикацию. Песочные часы при выключенной публикации: «на витрину не отправляли». Подсказка кнопки в том же попапе, что у обновления карточек.
- BUILD UI 20.12: итог цикла — всплывающая подсказка справа сверху у кнопки, 5 секунд или пока курсор на кнопке. Подсказка кнопки пропадает после нажатия. Текст над «Добавить артикул» и над таблицей убран.
- BUILD UI 20.12: наведение на «Синхронизировать сейчас» снова показывает подсказку кнопки, не итог проверки.
- BUILD UI 20.12: подсказка «Обновить карточки» прячется после нажатия. Итог справа сверху и подсказки кнопок независимы.
- BUILD UI 20.12: список «Подтянуть из каталогов» подписан и идёт по алфавиту сверху вниз по колонкам. Сейчас там 336 артикулов белья, которых нет в таблице.
- BUILD UI 24.12: список каталога сортируется по расцветке (хвост после последнего дефиса). Кнопки «Выделить все» и «Снять выделение». Тест сортировки 2/2, `tsc` frontend ✅. В браузере 336 артикулов: `bananizeleniy` идут подряд. «Снять выделение» снимает все 336, «Выделить все» возвращает. В таблицу ничего не добавлял.
- BUILD UI 24.12: у «Подтянуть из каталогов» подсказка при наведении. После клика прячется, после ухода курсора снова появляется. Тесты UI 8/8. В браузере текст виден, таблица осталась из 2 артикулов.

## Description

Один физический остаток по артикулу пула → публикуется на 6 витрин (IVF/ТК × Ozon/WB/ЯМ). FBS-заказы со включённых витрин резервируют, отгрузки списывают физический остаток, остаток перезаписывается на всех витринах.

## Требования (интервью VAN)

| # | Решение |
|---|---------|
| 1 | Пул общий для IVF и ТК. 6 переключателей витрин на артикул, по умолчанию вкл. |
| 2 | Витрина выкл. → полностью вне синхронизации (не пушим, её заказы пул не трогают). |
| 3 | Ввод = **физический** остаток (вкл. товар под неотгруженные заказы). |
| 4 | Ввод: таблица в UI (inline) + Excel «артикул; количество». |
| 5 | Автоопрос вкл/выкл + интервал (мин) в UI · кнопка «Синхронизировать сейчас» · вебхуки Ozon/ЯМ. |
| 6–7 | Только FBS. Один склад на витрину, выбор в настройках кабинета (автовыбор, если склад один). |
| 7+ | ЯМ: склад 1288219 общий для FBS и DBS — **учитываем только FBS-заказы** (решение пользователя). |
| 8 | Дашборд — источник истины, каждый цикл перезаписывает остаток на МП. |
| 9 | Страховочный запас: глобальный (0) + переопределение на артикуле. |
| 10 | Список артикулов ведёт пользователь (ручн./Excel) + помощник «подтянуть из каталогов». Показ наличия карточки на витрине. Единица учёта в модели (v1 = шт). |
| 11 | Возвраты — вручную. Отмена до отгрузки снимает резерв. |
| 12 | Оповещения только в UI. |

## Результаты Technology Validation (живой кабинет IVF, 16.12.2026, read-only)

| Факт | Следствие |
|------|-----------|
| Артикулы: `{ТИП}-{МП}-{хвост}`. Ozon `DC-OZN-145210-byaz-koketkakrasniy`, WB `DC-WB-145210-byaz-koketkakrasniy`, **ЯМ использует OZN-артикулы**. В каталоге WB встречаются OZN-артикулы (`PC-OZN-7070SET2-PSMS1`). | Ключ пула = артикул без маркера МП (`DC-145210-byaz-koketkakrasniy`) + без префикса кабинета ТК `2`. Нужен ручной override привязки. |
| Бельё: Ozon 319 / WB 101 / ЯМ 254 оффера. | Объём мал → полный пуш каждый цикл укладывается в лимиты. |
| WB: 1 склад `320984`; в заказе есть `chrtId`; карточка `sizes[0].chrtID`; `POST /api/v3/stocks/{wh}` читает остаток по `chrtIds` ✅. | Кэш WB-карточек расширить `chrtId`. |
| Ozon: 1 FBS-склад `IV_stock` `23619432449000` (`POST /v2/warehouse/list`). `/v1/warehouse/list`, `/v1/.../stocks-by-warehouse/fbs` → 404. | Использовать `/v2/warehouse/list`, остатки читать `/v4/product/info/stocks`. |
| ЯМ: business `106619420`, FBS campaign `83666736`, склад `1288219`. v3 `offers/stocks` требует `partnerWarehouseId`. | Пуш v4 `offers/stocks/update` с `partnerWarehouseId`. |
| ⚠️ Ozon: семантика резерва не подтверждена эмпирически (нет активных бельевых отправлений). Док: «остаток без учёта зарезервированных». | Шлём `published` (как WB/ЯМ). В BUILD — проверка на 1 товаре: пуш → чтение `present/reserved`. |
| `tsc` backend + frontend — ✅ baseline. Новых зависимостей не нужно (`pg`, `axios`, `xlsx` есть). | — |

## Technology Stack

- Backend: Express 5 + TS, `pg` (PostgreSQL 16 в compose), `axios`, `xlsx`. Планировщик — in-process `setTimeout`-цикл (без cron-зависимостей).
- Frontend: React 18 + Vite, существующий `api/client.ts`, стили `global.css`.
- Хранилище: PostgreSQL (новые таблицы в `ensureSchema`).

## Technology Validation Checkpoints

- [x] Стек определён, новых зависимостей нет
- [x] API всех трёх МП проверены на живом кабинете (склады, идентификаторы, чтение остатков)
- [x] Baseline `tsc` backend/frontend проходит
- [x] Пуш остатка на 1 тестовый товар на каждой МП + обратное чтение. 20.12: `DC-145210-byaz-koketkakrasniy`, published 28. WB 28, ЯМ 28, Ozon FBS present 31 / reserved 3
- [x] Ozon резерв: отправили 28, после пуша `present=31`, `reserved=3`. `present = stock + reserved`, в `stock` уходит количество без резерва

## VAN QA 20.12.2026 — PASS

Пройдено: Node 22 / npm 10, пакеты в корневом `node_modules`, `tsc` backend+frontend, 93 unit-теста, Docker, Postgres с хоста на `127.0.0.1:5433`, ключи IVF Ozon/WB/ЯМ, чтение складов и остатков.

Снятые блокеры:
1. `WB_API_TOKEN` заменён: право записи, Content + Marketplace, склады и карточки отвечают 200. Срок до 20.06.2027.
2. Повторное подключение к `localhost:5432` не удалось. Локально: `docker-compose.override.yml` → `127.0.0.1:5433`, `DATABASE_URL` на `localhost:5433`. Файл в `.gitignore`, на VPS не попадает. `docker-compose.yml` не менялся.

Живая запись 20.12 после замены ключа: Ozon Admin, `/v2/products/stocks` доступен. Тестовый артикул записан на IVF Ozon/WB/ЯМ. `publish_enabled` оставлен выключенным.

Учтено для BUILD, не блокеры старта кода:
- Каталоги уже без маркеров МП: Ozon 319, WB 57, ЯМ 328 бельевых артикулов. Identity-ключ подтверждён.
- За 14 дней 27 из 47 бельевых заказов WB ещё со старым артикулом `…-WB-…`. Пока такие заказы открыты, identity их не сопоставит.
- Активный FBS-склад Ozon сейчас `СЦ (Коляново)` `1020002072018000`. `IV_stock` disabled. Второй created-склад — rFBS `РФБС Эспресс`, в выбор FBS не брать.
- Список отправлений Ozon: `/v4/posting/fbs/list` (v3 → 404).
- ЯМ заказы: `dates.updateDateFrom/To` в ISO datetime, не `YYYY-MM-DD`.
- Чтение остатков ЯМ: `POST v2/campaigns/{id}/offers/stocks` отдаёт FIT/FREEZE/AVAILABLE. v3 `businesses/.../offers/stocks` с `limit` вернул пустой список.
- WB: остатки читаются по `chrtId` из заказов; выборка chrtId только из текущего списка карточек дала пустой ответ.
- ТК: есть только `TK_OZON_*`. `TK_WB_API_TOKEN` и `TK_YM_API_TOKEN` в `.env` нет.
- `.env.example` не содержит `YM_API_TOKEN` и `TK_*`.

## Architecture

```mermaid
flowchart LR
  UI["/stock-sync page<br>+ Settings section"] --> API["routes/stockSync.ts"]
  WH["Ozon push / YM notification"] --> HOOK["routes/stockWebhooks.ts<br>(вне basic auth, секрет в пути)"]
  HOOK -->|nudge| SCHED["stockScheduler<br>интервал + debounce"]
  API -->|run now / settings| SCHED
  SCHED --> ENGINE["stockSyncEngine.runCycle()"]
  ENGINE --> ADP["Channel adapters<br>ozon / wb / ym × ivf / tk"]
  ENGINE --> REPO["stockRepository (PG)"]
  ADP --> MP["Ozon / WB / YM APIs"]
```

**Цикл `runCycle(trigger)`** (под `pg_try_advisory_lock`, один одновременно):
1. Для каждой включённой витрины: `adapter.fetchOrders(window)` → upsert `stock_orders` (статус → `active|shipped|cancelled`).
2. Применить отгрузки идемпотентно: `active→shipped` и `shipment_applied=false` → `on_hand -= qty`, движение в ledger.
3. `reserved(article) = Σ qty active` по включённым витринам.
4. `published = max(on_hand − reserved − buffer, 0)`.
5. Для каждой витрины × вкл. артикула с привязкой: `adapter.pushStocks()` (батчи под лимиты) → `stock_push_log`, обновить `last_pushed_*`.
6. Ошибка одной витрины не валит остальные; итог → `stock_sync_runs`.

## Data Model (PG, черновик → CREATIVE)

| Таблица | Поля |
|---------|------|
| `stock_items` | `article` PK (ключ пула), `title`, `unit` ('pcs'), `on_hand`, `buffer` NULL, `counted_at`, `created_at`, `updated_at` |
| `stock_item_channels` | `article`, `channel_id` (`ivf:ozon` …), `enabled` (true), `mp_ref` JSONB (`chrtId`/`offerId`), `card_status` (`ok|missing`), `refs_checked_at`, `last_pushed_qty`, `last_pushed_at`, `last_error`; PK(article, channel_id) |
| `stock_channel_settings` | `channel_id` PK, `warehouse_id`, `warehouse_name` |
| `stock_sync_settings` | singleton: `auto_enabled`, `interval_min`, `default_buffer`, `publish_enabled` (false), `webhook_secret` |
| `stock_orders` | `channel_id`, `order_id`, `line_key`, `article`, `qty`, `state`, `mp_status`, `created_at_mp`, `first_seen_at`, `state_changed_at`, `shipment_applied`; PK(channel_id, order_id, line_key) |
| `stock_movements` | `id`, `article`, `delta`, `on_hand_after`, `reason` (`set|excel|shipment|manual`), `ref`, `created_at` |
| `stock_sync_runs` | `id`, `trigger` (`auto|manual|webhook`), `started_at`, `finished_at`, `status`, `summary` JSONB |
| `stock_push_log` | `run_id`, `channel_id`, `article`, `qty`, `ok`, `error`, `created_at` (ретенция 30 дн) |

## Affected Subsystems / Files

**Backend — новое** (`backend/src/services/stockSync/`):
- `channels.ts` — реестр 6 витрин (`STORES × ['ozon','wb','ym']`), `ChannelId`.
- Ключ пула — существующий `toLogicalMarketplaceArticle()`; обратное — `marketplaceArticlePrefix + article` (отдельный модуль не нужен).
- `adapters/types.ts` — `StockChannelAdapter { listWarehouses; resolveRefs; fetchOrders; pushStocks; readStocks }`.
- `adapters/ozonStockAdapter.ts`, `wbStockAdapter.ts`, `ymStockAdapter.ts` (+ тесты маппинга статусов).
- `stockRepository.ts` — SQL; `stockLedgerService.ts` — set/Excel/shipments; `stockSyncEngine.ts`; `stockScheduler.ts`.
- `routes/stockSync.ts` (CRUD, Excel, run, runs, settings, warehouses, catalog-suggest), `routes/stockWebhooks.ts`.

**Backend — изменения:**
- `db/pool.ts` — схема новых таблиц.
- `app.ts` — webhooks-роутер **до** basic auth; подключить `stockSync` роутер.
- `index.ts` — старт `stockScheduler` после `ensureSchema`.
- `wbTitlesCacheService.ts` — сохранять `chrtIdByArticle` (без поломки существующего кэша).
- `warehouseStockService.ts` — вынести парсер «артикул; кол-во» в общий util, переиспользовать.
- `package.json` — новые тесты в `test`.

**Frontend:**
- `pages/StockSyncPage.tsx` + компоненты `StockSyncTable`, `StockChannelToggle`, `StockSyncToolbar`, `StockCatalogSuggestDialog`, `StockSyncJournal`.
- `components/StockSyncSettingsBlock.tsx` в `SettingsPage` (склад на витрину × кабинет, авто/интервал, глобальный запас, URL вебхуков).
- `App.tsx` роут `/stock-sync`, `Layout.tsx` пункт меню «Остатки».
- `api/client.ts`, `types.ts`.

## Implementation Plan (фазы)

### Фаза 1 — Фундамент данных
- [x] Схема PG + `stockRepository`
- [x] `channels.ts` (6 витрин, артикул витрины = префикс кабинета + артикул пула)
- [x] `stockLedgerService`: set on_hand (UI/Excel), движения; Excel-парсер в ledger

### Фаза 2 — Адаптеры витрин (read)
- [x] `listWarehouses` (Ozon `/v2/warehouse/list`, WB `/api/v3/warehouses`, ЯМ `v3/businesses/{id}/warehouses` FBS)
- [x] `resolveRefs`: Ozon `offer_id`, WB `chrtId` из карточек, ЯМ `offerId`
- [x] `fetchOrders` + маппинг статусов → `active|shipped|cancelled` (+ тесты)
- [x] `readStocks` для сверки

### Фаза 3 — Движок
- [x] `runCycle` (lock, ingest, shipments, compute, push, логи), изоляция ошибок витрин
- [x] `pushStocks`: Ozon ≤100/запрос, разбор `result[].errors`; WB ≤1000, проверка обратным чтением; ЯМ v4, `rejectedOffers`
- [x] Baseline при вводе остатка: перед `set` — ingest заказов, уже отгруженные помечаются `shipment_applied`
- [x] `stockScheduler`: интервал из настроек, debounce nudge ≥35 с (лимит Ozon 30 с на пару)

### Фаза 4 — API + вебхуки
- [x] REST `/api/stock-sync/*`
- [x] `/api/webhooks/ozon/:secret` (`TYPE_PING` → `{version,name,time}`; события → nudge)
- [x] `/api/webhooks/ym/:secret/notification` (`PING` и события заказов → nudge)

### Фаза 5 — UI
- [x] Страница «Остатки»: таблица, inline-ввод, 6 переключателей, фильтры, Excel, каталог, синхронизация, журнал
- [x] Блок настроек в `SettingsPage`

### Фаза 6 — Проверка
- [x] `tsc` + unit-тесты 105/105
- [x] Dry-run цикла на живом кабинете (без пуша). `DC-145210-byaz-koketkakrasniy`: физ 33, резерв 4, published 29. Остатки МП не изменились: Ozon 33, WB 13, ЯМ 31
- [x] Пуш на 1 товар на каждой МП + чтение обратно. Авто и `publish_enabled` пока выключены
- [x] Обновить `techContext.md`, `systemPatterns.md`, docs

## Reflection Highlights
- **What Went Well**: identity-ключ, dry-run, живой пуш одного артикула, Ozon `present = stock + reserved`.
- **Challenges**: read-only ключи, смена версий Ozon API, лаг чтения WB после PUT, старые WB-артикулы в открытых заказах.
- **Lessons Learned**: роль ключа проверять отдельно от чтения; `.env` без рестарта процесс не видит.
- **Next Steps**: `/archive`; залить пул; включать публикацию только после dry-run всего списка.

## Creative Phases Required

- [x] **Data/Algorithm** — identity-ключ + префикс ТК; маппинг статусов; baseline; идемпотентность.
- [x] **Architecture** — in-process планировщик, advisory lock, nudge/debounce, dry-run, вебхуки.
- [x] **UI/UX** — плотная таблица + блок настроек.

## Dependencies

- PostgreSQL (`DATABASE_URL`) — без БД функционал выключен (как `price_median_watch`), API → 503.
- Токены: WB — категории Маркетплейс + Контент; ЯМ — `offers-and-cards-management` + заказы; Ozon — товары/остатки/FBS.
- Публичный HTTPS на VPS для вебхуков (nginx уже проксирует).
- ТК: ключи `TK_*` для будущих витрин (сейчас бельё там не продаётся → витрины без карточек = `missing`).

## Challenges & Mitigations

| Риск | Митигация |
|------|-----------|
| Разные артикулы на МП, аномалии (OZN в WB) | Пользователь унифицирует артикулы; не совпавшие видны как «нет карточки» |
| Двойное списание при пересчёте | Резерв — производная из снимка активных заказов; отгрузка списывается 1 раз (`shipment_applied`); baseline при `set` |
| Гонка: заказ между ingest и push | ingest сразу перед push в одном цикле + страховочный запас + следующий цикл исправит |
| Ozon: пара не чаще 1/30 с, 80 rpm | Батчи по 100, мин. интервал ≥1 мин, debounce вебхуков ≥35 с, `TOO_MANY_REQUESTS` → ретрай в след. цикле |
| WB `204` без применения | Обратное чтение `POST /api/v3/stocks/{wh}` по `chrtIds` после пуша |
| ЯМ v2 stocks отключают 02.06.2027 | Сразу v4 `offers/stocks/update` |
| ЯМ DBS делит склад с FBS | Учитываем только FBS (решение). ⚠️ Если бельё видно в DBS — продажи там не спишут пул. Показать предупреждение в настройках |
| Отмена после отгрузки (`cancelled_after_ship`) | Это возврат → без автоматики (треб. 11), только запись в журнал |
| Вебхук открыт наружу | Роут вне basic auth, секрет в пути, обработчик только «пинает» цикл, данные не доверяет |
| Падение/рестарт контейнера | Состояние в PG, цикл идемпотентен, авто-возобновление планировщика при старте |
| Семантика резерва Ozon | Проверка в VAN QA на 1 товаре до включения авто |

---

## Отложено: `price-control-median-watch` (Level 2)

Реализовано (PG-метки «ждут медиану», буст акций). Осталось: `[ ]` ручная проверка переключателя в UI → затем REFLECT/ARCHIVE.
