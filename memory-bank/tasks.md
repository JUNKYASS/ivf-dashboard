# Tasks

**Task ID:** `price-control-median-watch`  
**Сложность:** Level 2  
**Статус:** PLAN → BUILD

## Цель

Метки «ждут медиану» (Ozon) — общие для всех пользователей и браузеров. «Завышена» без них. Понятный UI, не кнопка «М».

## План

### 1. PostgreSQL (Docker)

- Сервис `postgres:16-alpine` в `docker-compose.yml`, volume `postgres-data`.
- `DATABASE_URL` в `.env.example` и `environment` у `app`.
- `depends_on: postgres` у `app`.

### 2. Backend

- Зависимость `pg`.
- `backend/src/db/pool.ts` — пул, `ensureSchema()` при старте.
- Таблица `price_median_watch (store_id, marketplace, offer_id, created_at)`, PK по тройке.
- `priceMedianWatchService.ts`: `list`, `setActive`.
- API:
  - `GET /api/marketplace/stores/:storeId/price-median-watch?marketplace=ozon` → `{ offerIds }`
  - `PUT` body `{ marketplace, offerId, active }` → `{ offerIds }`
- В ответ `POST price-control` (ozon) — поле `medianWatchOfferIds`.

### 3. Frontend

- Удалить `priceControlMedianWatch.ts` (localStorage).
- `api.getPriceMedianWatch` / `api.setPriceMedianWatch`.
- Загрузка меток при смене кабинета/MP и после анализа.
- Чип **«Ждут медиану»** (было «Медиана»).
- Колонка с `toggle-field` «Ждёт медиану» (не у артикула). Статус: «Ждёт медиану» / «Завышена — ок».

### 4. Проверка

- [x] `tsc` backend + frontend
- [x] тест сервиса (MP + кабинеты ivf/tk)
- [x] postgres up (`docker compose up -d postgres`); старт бэкенда без падения если БД офлайн
- [ ] переключатель в UI (ручная проверка)

## Буст акций (restore)

- [x] `ozonActionsSnapshot.ts` — `/v1/actions`, `/v2/actions/products`, `/v2/actions/candidates` (эластичная)
- [x] `POST .../price-control/boost` — отдельная кнопка «Буст акций», не в «Анализ цен»
- [x] UI: колонки буст/акции при `boostStatus === ok`

**Ответ на вопрос API:** `current_boost %` только у **участников** эластичного бустинга. **Кандидаты** — `price_min_elastic` → «Подходит/Не подходит», без %. Вне акции и кандидатов — «—», отдельного метода нет.

## Изоляция кабинетов

- PK: `(store_id, marketplace, offer_id)` — IVF и ТК не делят метки.
- API: `/stores/:storeId/...` — фронт шлёт активный `storeId`, при смене кабинета — перезагрузка меток.

## Чеклист (legacy localStorage)

- [x] Чип и фильтр «Завышена» без помеченных — логика на клиенте
- [x] БД вместо localStorage
- [x] UI toggle в колонке