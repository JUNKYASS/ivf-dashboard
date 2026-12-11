# Task: ГОСТ в строке копирования при плотности ≥ 140

**ID:** `supplier-copy-gost-density`
**Complexity:** Level 2 — Enhancement
**Status:** BUILD complete. Next: `/reflect`
**Priority:** High
**Estimated effort:** Small (~30 мин)

## Description

Кнопка «Скопировать арт. поставщика» на `/orders` собирает текст в `formatSupplierCopyLine`. Для строки с шириной и плотностью, если плотность **≥ 140**, после граммовки пишем ` ГОСТ`.

Было: `Бязь 150см 140гр / 1 шт / 315 рис. Креатив, …`
Стало: `Бязь 150см 140гр ГОСТ / 1 шт / 315 рис. Креатив, …`

Плотность берётся как сейчас: сегмент `[1]` артикула маркетплейса, 6 цифр, последние 3 (`GT-150140-BZ-…` → 140). Порядок материалов, ширина, количество, артикул поставщика, группировка по кабинетам, жирное количество в HTML — без изменений.

## Requirements

- [x] `densityGr >= 140` → `{density}гр ГОСТ`
- [x] `densityGr < 140` → `{density}гр` как сейчас (`GT-220120-BZ` → `120гр`)
- [x] Граница 140 включительно
- [x] Правило на любой материал, не только бязь (`CHN-150230-OXF600D` → `230гр ГОСТ`)
- [x] Ветки без пары ширина+плотность не трогаем (`артикул (материал) Кол-во:` и `артикул Кол-во:`)
- [x] Копирование артикула маркетплейса не трогаем
- [x] В HTML жирным остаётся только `{quantity} шт`, ` ГОСТ` в префиксе

## Technology Stack

- Frontend: React 19, TypeScript, Vite. Новых пакетов нет.
- Backend: дубль форматтера, Express + TypeScript. Новых пакетов нет.
- Тест: `tsx --test` + `node:test`, как остальные тесты репозитория.

## Technology Validation Checkpoints

- [x] Проект уже поднят: frontend `http://localhost:5173/`, backend `http://localhost:3000`
- [x] Зависимости на месте, новых нет
- [x] `npx tsc -p frontend --noEmit` — exit 0 (2026-12-11)
- [x] Hello world не нужен: чистая подстановка строки в существующей функции
- [x] Тест форматтера: frontend 6/6, backend `npm test` 71/71, `tsc` обоих пакетов exit 0 (2026-12-11)

## Components

Меняем:

- `frontend/src/utils/fabricMaterial.ts` — буфер кнопки. `formatDensityLabel(densityGr)` и вызов в `formatSupplierCopyLine`
- `backend/src/utils/fabricMaterial.ts` — тот же суффикс в `formatSupplierArticleForCopy`. На кнопку не влияет (вызовов нет), держим близнеца в синхроне

Новый тест:

- `frontend/src/utils/fabricMaterial.test.ts` — `formatOrderRowForCopy`

Не трогаем: сортировку, `OrderSupplierGroup.tsx`, парсер, стикеры, подписи листов Galtex «140гр».

## Implementation Plan

1. [x] `formatDensityLabel`: `>= 140` → `` `${n}гр ГОСТ` ``, иначе `` `${n}гр` ``
2. [x] Подставить в префикс frontend: `` `${materialName} ${widthCm}см ${formatDensityLabel(densityGr)} / ` ``
3. [x] Та же подстановка в backend `formatSupplierArticleForCopy`
4. [x] Тест `npx tsx --test frontend/src/utils/fabricMaterial.test.ts` — 6/6. Backend `src/utils/fabricMaterial.test.ts` в `npm test` — 71/71
5. [ ] Браузер: страница `/orders` открылась, «Получить заказы» отработал, кнопка «Скопировать арт. поставщика» есть. Клик и чтение буфера не дожаты: инструменты браузера после этого стали отклоняться классификатором. Текст строки закрыт тестом `formatOrderRowForCopy`, его и вызывает кнопка

## Creative Phases Required

Нет. Формат задан, UI кнопки не меняется.

## Dependencies

- `parseMarketplaceArticleDimensions` — плотность уже есть
- `formatOrderRowForCopy` → `copyRows` в `OrderSupplierGroup.tsx`

## Challenges & Mitigations

- Плотность не распарсилась (нет 6 цифр в сегменте `[1]`): строка остаётся в старой ветке, ГОСТ не приписываем
- Близнец на backend никто не вызывает: всё равно правим, чтобы формат не разъехался
- В буфере два MIME (text/plain и text/html): суффикс в обоих, жирный только у количества

## Status

- [x] Initialization complete
- [x] Planning complete
- [x] Technology validation complete
- [x] Implementation

## Commands

- `npx tsx --test frontend/src/utils/fabricMaterial.test.ts` — 6 pass
- `npm test -w backend` — 71 pass (скрипт гоняет все тесты, включая `src/utils/fabricMaterial.test.ts`)
- `npx tsc -p frontend --noEmit` и `npx tsc -p backend --noEmit` — exit 0

## Current Status

- Phase: BUILD complete
- Next: `/reflect`
- Браузерный буфер не прочитан: см. шаг 5 плана

---

# Task: CI build — storeId на `{}`

**ID:** `ci-config-storeid-type`  
**Complexity:** Level 1 — Quick Bug Fix  
**Status:** исправлено локально, нужен commit + push

## Bug Fixes

- [x] [Level 1] Fixed: `tsc` падает на `req.params.storeId` (2026-12-11)
  - Issue: GitHub Actions `build-and-push` → `npm run build` в backend. `TS2339: Property 'storeId' does not exist on type '{}'` в `backend/src/routes/config.ts:65`. Образ не собрался, на сервер ничего не уехало.
  - Solution: строка была мёртвой. Роут `POST /config/mapping` без `:storeId`, Express 5 типизирует `req.params` как `{}`. Хендлер и так пишет в IVF напрямую. Присвоение удалено.
  - Files changed: `backend/src/routes/config.ts`
  - Verification: `npx tsc --noEmit` в `backend` — exit 0

---

# Task: Контроль цен Ozon

**ID:** `price-control-ozon`  
**Complexity:** Level 3 — Feature  
**Status:** BUILD complete. Следующий режим: REFLECT.

## Description

Страница «Контроль цен»: кабинет IVF или ТК, маркетплейс пока только Ozon, кнопка «Анализ цен». Показываем товары Ozon «В продаже», у которых предельная цена вышла из коридора относительно ограничения для акций и стратегий. Цены в Ozon не пишем.

Порог верхней границы: **7%** (было 8% на VAN, пользователь сменил на PLAN).

## Technology Stack

- Frontend: React 18, TypeScript, Vite, React Router. Новых пакетов нет.
- Backend: Express, TypeScript, axios через `ozonHttpClient`. Новых пакетов нет.
- Storage: нет. Результат только в ответе API.
- Тесты: `node:test` + `tsx`, как `marketplaceEnvService.test.ts`.

## Technology Validation Checkpoints

- [x] Проект уже инициализирован (`npm run dev` / workspaces)
- [x] Зависимости на месте: express, axios, react, react-router. Новых нет
- [x] Конфиг сборки валиден: `npx tsc -p backend --noEmit` и `npx tsc -p frontend --noEmit` — exit 0 (2026-12-10)
- [x] Proof of concept: живой `POST /v5/product/info/prices` по эталону вернул 200, поля сверены в VAN
- [x] Hello world / test build: typecheck обоих пакетов зелёный. Полный `npm run build` на PLAN не гонялся — скрипт тот же `tsc` + vite, конфиг не меняется

## Requirements

- [ ] Роут `/price-control`, пункт навигации «Контроль цен»
- [ ] Один кабинет за запрос: IVF или ТК. Ключи из `getStoreCredentials`
- [x] Маркетплейс: Ozon, Wildberries, Яндекс Маркет. Кнопка читает только выбранный. Яндекс: только `offer-prices` кабинета, без карточек и без обхода FBS/FBY/DBS
- [ ] Кнопка «Анализ цен», без фонового опроса и без записи цен
- [ ] Товары `visibility: IN_SALE`
- [ ] Предельная цена = `price.price`. Ограничение = `price.min_price`
- [ ] Коридор включительно: `min <= price <= round(min * 1.07)` в копейках
- [ ] `price < min` → «занижена»
- [ ] `price > верх` → «завышена»
- [ ] `min <= 0` или `price <= 0` → группа «нет ограничения», не смешивать с нарушениями
- [ ] В ответе и на экране нет товаров внутри коридора
- [ ] Название и SKU добираем только для строк результата

## Algorithm

Чистая функция `classifyOzonPrice(price, minPrice)` в `priceControlService.ts`.

```ts
const PRICE_CONTROL_UPPER_RATIO = 1.07;

const priceK = Math.round(price * 100);
const minK = Math.round(minPrice * 100);
if (priceK <= 0 || minK <= 0) return 'no_limit';
if (priceK < minK) return 'low';
const upperK = Math.round(minK * PRICE_CONTROL_UPPER_RATIO);
if (priceK > upperK) return 'high';
return 'ok';
```

Эталон IVF `CHN-150230-OXF600D-10-n-70-multicam`: price 5100, min 4630. Верх `Math.round(463000 * 1.07) = 495410` (4954.10 ₽). 5100 → `high`.

`marketing_seller_price` не читаем: на срезе VAN по 762 IN_SALE IVF он совпал с `price.price`.

Сортировка ответа: `low`, затем `high`, затем `no_limit`. Внутри low/high — по модулю отклонения в копейках, по убыванию. Внутри `no_limit` — `offerId` localeCompare `ru`.

Отклонение: `(price - min)` в рублях и процентах от min. Для `no_limit` оба поля `null`.

## API contract

`POST /api/marketplace/stores/:storeId/price-control`

Body: `{ "marketplace": "ozon" }`. Иной marketplace → 400. Неизвестный store → 400. Нет ключей Ozon → 400.

```ts
type PriceControlRow = {
  offerId: string;
  productId: number;
  sku: number | null;
  name: string | null;
  price: number;
  minPrice: number | null;
  deviationRub: number | null;
  deviationPercent: number | null;
  status: 'low' | 'high' | 'no_limit';
};

type PriceControlResponse = {
  storeId: 'ivf' | 'tk';
  marketplace: 'ozon';
  analyzedAt: string;
  upperRatio: 1.07;
  totalInSale: number;
  counts: { low: number; high: number; noLimit: number };
  rows: PriceControlRow[];
};
```

Ozon:

1. `POST /v5/product/info/prices`, `filter.visibility = IN_SALE`, `limit: 1000`, cursor до пустой страницы, потолок 20 страниц.
2. Классификация.
3. Для строк не `ok`: `POST /v3/product/info/list` пачками по 100 `offer_id` — `name`, `sku`. Ошибка этой догрузки не роняет анализ: имя остаётся `null`.

Таймаут Ozon 60 с, клиент `ozonPost`.

## Components Affected

Новые:

- `backend/src/services/priceControlService.ts` — fetch, classify, sort
- `backend/src/services/priceControlService.test.ts` — только чистая классификация, без HTTP
- `frontend/src/pages/PriceControlPage.tsx`

Меняем:

- `backend/src/routes/marketplace.ts` — тонкий POST
- `backend/package.json` — добавить тест в скрипт `test`
- `frontend/src/App.tsx` — роут
- `frontend/src/components/Layout.tsx` — пункт меню после «Отзывы»
- `frontend/src/api/client.ts` — `analyzePrices(storeId)`
- `frontend/src/types.ts` — типы ответа
- `frontend/src/styles/global.css` — модификаторы строк таблицы, без новой визуальной системы

Не трогаем: парсер, заказы, стикеры, кэш товаров, запись цен `/v1/product/import/prices`.

## UI

Решение: `memory-bank/creative/creative-price-control.md`.

- Заголовок «Контроль цен»
- `clay-card`: кабинет IVF/ТК, один активный, default `ivf`. Маркетплейс: Ozon активен, WB и Яндекс Маркет `disabled`
- Кнопка `clay-btn` «Анализ цен» / «Считаем...»
- Сводка-фильтр: три кнопки «Занижена / Завышена / Нет ограничения» со счётчиками API. По умолчанию все группы. Клик оставляет одну, повтор показывает все. Фильтр клиентский
- Одна таблица `.orders-table`. Фон строки: orange 16% `low`, red 16% `high`, gray 16% `no_limit` через `color-mix` и системные токены
- Колонки: Товар (артикул, название до 30 символов + `...`, `title` с полным названием, SKU мелко), предельная, ограничение, отклонение `₽ (%)`, статус
- `< 900px`: таблица скрыта, карточки как `.orders-mobile-card`
- Пустой результат: «Все цены в коридоре». До первого анализа этот текст не показываем
- Ошибка: `.error-banner`
- Смена кабинета сбрасывает результат и фильтр сводки. `StatusBadge` не используем

## Implementation Plan

1. [x] Чистая классификация и unit-тесты (границы копеек, эталон 5100/4630, `no_limit`)
2. [x] `priceControlService`: пагинация цен, фильтр, догрузка имён
3. [x] Роут POST и проверка store / marketplace / ключей
4. [x] Типы, `api.analyzePrices`, страница, роут, пункт меню, стили строк
5. [x] `npm test` бэкенда 68/68, `tsc` обоих пакетов
6. [x] Браузер: IVF 762 / завышена 22 / нет ограничения 12; ТК завышена 39; фильтр; сброс при смене кабинета; карточки на 390px
7. [x] `techContext.md`, `projectbrief.md`, `progress.md`
8. [x] Колонки сжаты: «Товар» (название 30 + `...`, `title`, SKU) и одно «Отклонение». Браузер IVF: 22 завышено, `580,00 (40,8%)`, карточки 390px
9. [x] Карточка < 900px компактная: название и SKU в одну строку, три цены в ряд, высота 87px на 390px. Кнопка копирования артикула в таблице и в карточке; клик пишет `offerId` и показывает «Скопировано»
10. [x] Результаты в `clay-card`, как таблица заказов: фон, скругление, padding 16px вокруг таблицы и карточек

## Creative Phases Required

- [x] UI/UX — `memory-bank/creative/creative-price-control.md`. Одна таблица, фон строки, сводка-фильтр, карточки до 900px
- [x] Architecture — без изменений плана. Сервис + POST, ключи только на сервере
- [x] Algorithm — без изменений плана. Копейки, `× 1.07`, границы включительно

## Dependencies

- `getStoreCredentials(storeId)` — `OZON_CLIENT_ID` / `OZON_API_KEY` и `TK_OZON_*`
- `ozonPost` + rate limit 250 мс
- `OZON_API_BASE_URL`
- `isStoreId` / `STORES`

## Challenges & Mitigations

- Каталог вырастет больше 1000: цикл по `cursor`, стоп на 20 страницах с явной ошибкой, если cursor ещё есть
- 429 Ozon: уже обрабатывает `ozonHttpClient`, текст ошибки уходит на баннер
- Имена не приехали: строка остаётся, `name: null`, артикул на месте
- `price` и `marketing_seller_price` когда-нибудь разойдутся: источник истины `price.price`, как в кабинете на эталоне
- Долгий ответ: кнопка блокируется. Сейчас IVF 762 и ТК 175 укладываются в одну страницу цен

## Testing Strategy

Unit:

- [x] `min` и `price` равны → `ok`
- [x] `price` равен верхней границе в копейках → `ok`
- [x] на 1 копейку выше → `high`
- [x] на 1 копейку ниже min → `low`
- [x] 5100 / 4630 → `high`
- [x] min 0, price 0, отрицательные → `no_limit`
- [x] сортировка групп

Integration с живым Ozon в тест не входит.

Browser: оба кабинета, оба направления подсветки если придут, группа без ограничения на IVF (на срезе 8% их было 15), disabled маркетплейсы, сброс результата при смене кабинета.

## Documentation Plan

- [x] `memory-bank/techContext.md` — endpoint
- [x] `memory-bank/projectbrief.md` — статус страницы после BUILD
- [x] `memory-bank/progress.md` — модуль
- Пользовательский гайд не пишем

## Checkpoints

- [x] Requirements
- [x] Components
- [x] Creative: UI зафиксирован, архитектура и формула без изменений
- [x] Implementation
- [x] Testing: backend 68/68, браузер IVF и ТК
- [x] Documentation

## Current Status

- Phase: BUILD — Яндекс Маркет
- Status: Яндекс только `offer-prices`. IVF: 3,4 с, проверено 2343, занижена 31, завышена 2047, нет ограничения 157. Фильтр `PUBLISHED` снят вместе с обходом магазинов
- Blockers: нет
- Команды: `ymPriceControlService.test.ts` и `priceControlService.test.ts` зелёные; `tsc` backend и frontend exit 0
