# Creative: страница «Цены» TK Ozon

**Feature:** `prices-unit-economics`  
**Дата:** 2026-12-27  
**Скоуп:** только TK Ozon  
**Style guide:** `memory-bank/style-guide.md` + токены `:root` в `frontend/src/styles/global.css`  
**План:** `memory-bank/tasks.md`

Три фазы: UI, архитектура, алгоритм агрегации. Калькулятор налога уже зафиксирован Excel-листом `TK Расчёт`.

---

## 🎨🎨🎨 ENTERING CREATIVE PHASE: UI/UX

**Focus:** страница `/prices`  
**Objective:** за один экран увидеть чистую и маржу по семействам, открыть полную сетку, подтянуть средние за период  
**Requirements:** русский UI, `page-title` / `clay-card` / `clay-btn` / `orders-table`, тёмная тема токенами, узкий экран до 900px

### 1️⃣ PROBLEM

18 семейств, у каждого ~15 жёлтых полей. Если вывалить всю Excel-сетку в таблицу, страница станет простынёй. Если прятать всё в модалку без ключевых цифр, мониторинг маржи пропадает. Анализ за месяц долгий: нужен явный период и статус, иначе кажется, что кнопка мертвая.

Пользовательский сценарий: открыл TK Ozon → увидел семейства → «Анализировать» за прошлый месяц → поправил цену → открыл семейство → поправил логистику → увидел новую чистую.

### 2️⃣ OPTIONS

- **A. Короткая таблица + модалка полной сетки.** Как просил пользователь.
- **B. Мастер-детейл: слева список, справа Excel.** Без модалки.
- **C. Аккордеон: клик раскрывает сетку внутри таблицы.**

### 3️⃣ ANALYSIS

| Критерий | A | B | C |
|----------|---|---|---|
| Скан 18 семейств | высокий | средний | низкий, строки прыгают |
| Полная сетка Excel | модалка, фокус | всегда справа, тесно | внутри строки, ломает таблицу |
| Мобильный экран | карточки + модалка | два столбца не влезают | аккордеон ок, таблица нет |
| Совпадение с дашбордом | как price-control | новый паттерн | новый паттерн |
| Запрос пользователя | да | нет | нет |

### 4️⃣ DECISION

**Selected: A.**

Каркас как `/price-control`.

Шапка:
- заголовок «Цены»
- ряд кабинетов: IVF disabled, ТК active
- ряд МП: Ozon active, WB и Яндекс disabled
- период: кнопка «Прошлый месяц» и два `input type=date`
- кнопка «Анализировать»
- статус: «Считаем… день 12 из 31» / ошибка / «Анализ 01.11–30.11, продаж 234»

Таблица в `clay-card`, колонки:
1. Семейство — `2GT-220120-BZ-33`
2. Цена
3. Себестоимость
4. Чистая
5. Маржа
6. Режим — `УСН 15%` / `минималка 1%` / `нет себестоимости`
7. Период анализа

Нет данных: прочерки, строка кликабельна, в модалке пустые жёлтые поля.

Клик по строке открывает модалку. Overlay как `.stock-excel-overlay`, карточка шире: `width: min(920px, 100%)`, внутренний скролл. Заголовок = семейство. Сетка как Excel, секции: товар, ставки, удержания, расчёт, итог. Жёлтые поля — инпуты с фоном `color-mix(in srgb, #f5d76e 55%, var(--bg-secondary))`. Расчётные поля только чтение.

Жёлтые поля: цена, себестоимость, ставка УСН, НДС, минималка, целевая маржа, комиссия, эквайринг, обработка, логистика, миля, обратная логистика, штраф.

Правка любого жёлтого поля сразу пересчитывает итог на клиенте. Сохранение на blur/debounce 400 мс.

Добавление семейства: поле + «Добавить» над таблицей. Ключ нормализуется: `2GT-220120-BZ-33` и `GT-220120-BZ-33` — одно семейство.

`< 900px`: таблица скрыта, карточки `.orders-mobile-card`. На карточке семейство, чистая, маржа, режим. Остальное в модалке.

Маржа ниже 7% — текст `--system-orange`. Отрицательная чистая — `--system-red`. Без себестоимости — `--label-secondary`.

Цены в Ozon не пушим. На странице нет кнопки публикации.

### 5️⃣ IMPLEMENTATION

- `PricesPage.tsx`, `PricesFamilyDialog.tsx`
- классы `.prices-*` в `global.css`
- не расширять `StatusBadge`
- disabled-кнопки кабинета/МП без перехода на пустую страницу

🎨 CREATIVE CHECKPOINT: UI/UX
- Decision: таблица + широкая модалка
- Next: архитектура

🎨🎨🎨 EXITING CREATIVE PHASE

---

## 🎨🎨🎨 ENTERING CREATIVE PHASE: ARCHITECTURE

**Focus:** хранение, API, анализ Ozon  
**Objective:** срез TK Ozon, ключ готов к IVF/WB/ЯМ, анализ укладывается в обычный HTTP

### 1️⃣ PROBLEM

Нужен ключ строки, чтобы потом добавить кабинеты без новой схемы. Калькулятор должен жить в одном месте: таблица и модалка не должны разъехаться. Анализ ходит в Ozon по дням — надо понять, синхронный POST или job.

Замер 2026-12-27, живой TK, throttle 250 мс как в `ozonHttpClient`: 7 дней начислений + каталог + цены = **2,3 с**. Оценка месяца ≈ **10 с**. В дампе ноя–дек максимум 93 начисления в день, это одна страница by-day. Docker здесь ни при чём: выключенный Docker просто не поднимает Postgres. Сейчас `ivf-dashboard-postgres-1` слушает `127.0.0.1:5433`.

### 2️⃣ OPTIONS

- **A. Синхронный analyze в HTTP.** Просто. На текущем объёме TK месяц ≈ 10 с, запас до 60 с nginx и 180 с Vite есть.
- **B. Job + poll.** Нужен, только если период или кабинет стабильно перевалит за 60 с.
- **C. SSE/stream прогресса.** Лишний протокол для десятисекундной кнопки.

Хранение:
- **P1. Postgres**, как stock-sync
- **P2. JSON в `backend/storage`**
- **P3. Только localStorage**

Калькулятор:
- **C1. Общий модуль нельзя шарить между пакетами без нового workspace.** Дублировать формулу на FE и BE с общими тестами-эталонами
- **C2. Считать только на сервере, каждое нажатие клавиши — запрос**
- **C3. Считать только на клиенте, сервер хранит входы**

### 3️⃣ ANALYSIS

| Критерий | A | B | C |
|----------|---|---|---|
| Месяц TK ≈ 10 с | ок | ок | ок |
| Запас до nginx 60 с | есть | есть | есть |
| Сложность | низкая | средняя | выше |
| Прогресс «день 12/31» | нет, хватит «Считаем…» | да | да |

P1 уже в проекте. P3 теряет данные между браузерами. P2 без транзакций хуже Postgres.

C2 убивает мгновенный пересчёт. C3 врёт в таблице, если формула на клиенте разъедется. C1 приемлем: два одинаковых модуля + тест на эталон Excel 946.44.

### 4️⃣ DECISION

**Синхронный analyze, Postgres, калькулятор на клиенте и сервере с общим эталоном.** Job+poll не делаем: на живом TK месяц укладывается примерно в 10 с. Если позже период или кабинет начнёт стабильно идти дольше 45 с — тогда вынести в job.

Схема:

```sql
CREATE TABLE prices_tax_profile (
  store_id TEXT NOT NULL,
  marketplace TEXT NOT NULL,
  usn_rate NUMERIC NOT NULL,
  vat_rate NUMERIC NOT NULL,
  min_tax_rate NUMERIC NOT NULL,
  target_margin NUMERIC NOT NULL,
  PRIMARY KEY (store_id, marketplace)
);

CREATE TABLE prices_family (
  store_id TEXT NOT NULL,
  marketplace TEXT NOT NULL,
  family_key TEXT NOT NULL,
  inputs JSONB NOT NULL,
  analysis JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, marketplace, family_key)
);
```

`family_key` без префикса кабинета: `GT-220120-BZ-33`. UI добавляет `2` для TK.

Сид TK Ozon: профиль 0.15 / 0.22 / 0.01 / 0.07 и 18 семейств. GT cost в `inputs.cost`. TT/LT `cost: null`.

`inputs` JSON:
`price, cost, commissionRate, acquiringRate, dropoff, logistics, lastMile, reverse, penalty`

Ставки налога живут в профиле кабинета, в модалке их можно править как жёлтые — patch профиля, не семьи. Иначе 18 копий ставки разъедутся.

API:
- `GET /api/prices/:storeId/:marketplace` — профиль + семьи + посчитанный итог
- `PATCH /api/prices/:storeId/:marketplace/families/:familyKey` — жёлтые поля семьи
- `PATCH /api/prices/:storeId/:marketplace/tax` — ставки
- `POST /api/prices/:storeId/:marketplace/families` — добавить семью
- `POST /api/prices/:storeId/:marketplace/analyze` `{ from, to }` → обновлённые семьи

Один анализ на `(store, mp)` за раз. Повторный POST, пока предыдущий не кончился, — 409. На кнопке «Считаем…». Таймаут клиента 120 с.

Analyze пишет в `inputs` только поля из отчётов: `price` если пустая или пользователь не правил после прошлого анализа? Решение: анализ обновляет средние удержаний и медиану цены всегда, себестоимость не трогает. Ручная цена после анализа снова жёлтая и сохраняется, пока не запустят новый анализ.

Ozon-адаптер: `ozonUnitEconomicsAnalyzeService`. Позже `wb…` / `ym…` с тем же выходом `FamilyReportAverages`.

Без `DATABASE_URL` — 503, как median watch.

Секреты только через `getStoreCredentials('tk')`. В лог не писать.

### 5️⃣ IMPLEMENTATION

```mermaid
flowchart LR
  UI[PricesPage] --> API[prices routes]
  API --> Repo[pricesRepository]
  API --> Ozon[ozonUnitEconomicsAnalyzeService]
  Ozon --> Accrual["/v1/finance/accrual/by-day"]
  Ozon --> Prices["/v5/product/info/prices"]
  Ozon --> Repo
  UI --> Calc[unitEconomics client]
  API --> CalcB[unitEconomics server]
```

- Роутер `backend/src/routes/prices.ts`, подключить в `app.ts`
- Не класть в `marketplace.ts`: там уже контроль цен, стикеры, отзывы

🎨 CREATIVE CHECKPOINT: Architecture
- Decision: Postgres + синхронный analyze + дубль калькулятора с эталоном
- Next: алгоритм

🎨🎨🎨 EXITING CREATIVE PHASE

---

## 🎨🎨🎨 ENTERING CREATIVE PHASE: ALGORITHM

**Focus:** начисления Ozon → поля Excel семейства  
**Objective:** средние на одну продажу, комиссия 50%, без residual

### 1️⃣ PROBLEM

Начисление POSTING содержит `seller_price` и услуги доставки. Эквайринг приходит отдельной ITEM-строкой type 1. Штраф 139 — NON_ITEM на тот же `unit_number`. Возврат даёт отрицательный `seller_price` и reverse-услуги без продажи. Если делить reverse на число возвратов, юнит-экономика продажи врёт. Поле `commission.amount` с декабря — остаток после скидки Ozon, не 50%.

Семейство надо склеить по SKU → offer_id. В каталоге TK 488 карточек, сид — 18 семейств. ZA-* и кривые GT не должны попасть в таблицу сами.

### 2️⃣ OPTIONS

- **A. Среднее на продажу семейства.** Reverse и штрафы / число продаж. Как Excel.
- **B. Медиана логистики.** Устойчивее к выбросам, кабинетный кэш врёт.
- **C. Брать одно последнее отправление.** Как первый Excel, пользователь отверг.

Комиссия:
- **K1. Всегда 50%, жёлтое поле**
- **K2. Среднее `|commission| / seller_price` из отчёта**
- **K3. Восстанавливать полную комиссию из выплаты**

Цена после анализа:
- **P1. Медиана текущих seller price карточек**
- **P2. Средняя фактическая цена продаж периода**
- **P3. Не трогать цену, только расходы**

### 3️⃣ ANALYSIS

A совпадает с прошлым решением «среднее, не медиана». B занижает расход. C пользователь отверг.

K2 на декабре даст ~5–20% вместо 50% и завысит прибыль. K3 хрупкий. K1 совпадает с Excel.

P1 — цена, которую можно поставить сейчас. P2 — история, часто ниже карточки. P3 оставляет пустую цену после первого анализа. Для мониторинга «какая цена стоит» нужен P1. Историческую среднюю можно показать в модалке справочно, в расчёт не класть.

### 4️⃣ DECISION

**A + K1 + P1.**

Ключ семейства:

```
strip leading "2" for TK display only
GT: /^(?:2)?GT-\d+-[A-Z]+-\d+/i
TT: /^(?:2)?TT-\d+-M-BZ-\d+/i
LT: /^(?:2)?LT-\d+-MCFS-\d+/i
иначе null
```

`2LT-240105-MCFS-1-1x1` → `LT-240105-MCFS-1`.

Карта SKU: `/v3/product/list` + `/v3/product/info/list`.

Проход по дням `[from, to]`, пагинация `last_id`.

Продажа: `POSTING`, `seller_price > 0`.  
`sales += quantity`  
копить `seller`, услуги `type_id` 16 / 32 / 29 / 98.  
`unit_number` → family.

Возврат: `POSTING`, `seller_price < 0` или нет seller и есть delivery — reverse. Type 45 / 59 тоже reverse. Не увеличивать sales.

ITEM type 1: acquiring семьи по SKU. Другие ITEM — в `other`, в юнит пока не кладём, кроме известных reverse.

NON_ITEM 93 / 94 / 139: если `unit_number` уже привязан к продаже семьи — штраф семьи. Иначе кабинетный штраф, в семью не размазывать.

После прохода, если `sales > 0`:

- `price` = медиана текущих цен карточек семьи; если карточек нет — средняя `seller/sales` периода
- `commissionRate` не трогать, дефолт 0.5
- `acquiringRate` = `|acquiring| / seller`
- `dropoff` = `|sum 16| / sales`
- `logistics` = `|sum 32| / sales`
- `lastMile` = `|sum 29 + 98| / sales`
- `reverse` = `|reverse total| / sales`
- `penalty` = `|penalty total| / sales`

Если `sales = 0`: не затирать inputs, в `analysis.sales = 0`, UI «нет продаж за период».

Калькулятор — формулы PLAN. Эталон: цена 13000, cost 4257, logistics 480, reverse 95.84, penalty 122, acquiring 157.90/12200 → чистая 946.44, маржа 7.28%, режим `УСН 15%`.

Нет cost: итог `null`, режим `нет себестоимости`.

### 5️⃣ IMPLEMENTATION

- `pricesFamily.ts` + тесты на 18 ключей и ZA
- `ozonAccrualAggregate.ts` чистая функция на фикстуре `accrual-2026-12-15.json` куска
- analyze service только ходит в API и кормит агрегат
- комиссию из отчёта в inputs не писать

🎨 CREATIVE CHECKPOINT: Algorithm
- Decision: средние на продажу, комиссия 50%, цена = медиана карточек
- Next: BUILD после `/build`

🎨🎨🎨 EXITING CREATIVE PHASE

---

## Quality score

| Category | Score |
|----------|------:|
| Documentation | 10 |
| Decision coverage | 10 |
| Option analysis | 9 |
| Impact | 9 |
| Verification | 8 |
| **Total** | **46/50** |

Порог 40 пройден.

## Готово к BUILD

- UI: таблица + модалка
- Архитектура: Postgres, синхронный analyze, адаптер Ozon
- Алгоритм: средние на продажу, комиссия 50%
