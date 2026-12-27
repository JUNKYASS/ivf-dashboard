# System Patterns

## Архитектурные решения

### Monorepo с npm workspaces
Корневой `package.json` оркестрирует `backend` и `frontend`. Скрипты `dev`, `build`, `prod` запускаются из корня.

### Backend: сервисный слой
- **Routes** — тонкие контроллеры, только HTTP-обработка
- **Services** — бизнес-логика (`generateService`, `ordersService`, `mappingLookupService`, `stickersService` / `*LabelsService`)
- **Stickers ≠ Orders** — этикетки живут в отдельных `ozonLabelsService` / `wbLabelsService`. Статусы другие (`awaiting_deliver`, `confirm+waiting+supplyId`); orders-сервисы не трогать.
- **Parsers** — отдельный модуль на поставщика (`galtex.ts`, `texdesign.ts`, …)

### Frontend: страницы + композиция компонентов
Каждая страница (`ParserPage`, `OrdersPage`) собирается из переиспользуемых блоков (`MappingBlock`, `ThresholdsBlock`, `SupplierCard`, `OrderSupplierGroup`).

### Единый mapping-файл
Один `mapping.xlsx` используется и парсером остатков, и обработкой заказов. Конфигурация листов — в `constants.ts` (`MAPPING_SHEETS`).

### Группировка заказов
Поставщик определяется по префиксу артикула (`SUPPLIER_PREFIX_CONFIG`). Специальные группы: `bedding` (SHF/DC/PC), `unmapped` (MT и несопоставленные).

### Синхронизация остатков (`stock-sync-central`)
- Витрина = кабинет × МП (`ivf:ozon` …). Адаптер на МП за интерфейсом `StockChannelAdapter`, движок не знает про конкретный API.
- Состояние в PostgreSQL; резерв — производная из снимка активных заказов, отгрузки списываются идемпотентно.
- Цикл под `pg_try_advisory_lock(87421001)`. `publish_enabled=false` — dry-run.
- Вебхуки только «пинают» цикл, данные берутся опросом API. Секрет в пути, роут до basic auth.
- Ozon: в `/v2/products/stocks` уходит количество без резерва. После записи `present = stock + reserved`. Сверять пуш с `present − reserved`.
- WB: `PUT /api/v3/stocks/{warehouseId}` отвечает 204 раньше, чем `POST` того же пути отдаёт новый остаток. После пуша читать повторно.

## Паттерны кода

### Константы в одном месте
`backend/src/constants.ts` — единый источник имён листов, ключей порогов, префиксов поставщиков.

### Дублирование утилит frontend/backend
`fabricMaterial.ts` существует в обоих пакетах — общая логика определения материала ткани.
Калькулятор юнит-экономики дублируется в `backend/src/services/prices/unitEconomics.ts` и `frontend/src/utils/unitEconomics.ts`. Эталон Excel: 13000 / 480 → 946.44.

### Обработка ошибок API
Middleware `errorHandler` в backend; frontend показывает статусы через `StatusBadge`.

## Соглашения

- TypeScript strict mode
- Именование файлов: camelCase для сервисов, PascalCase для React-компонентов
- API-пути: `/api/...`
- Роуты фронта: `/parser`, `/orders`, `/stickers`, `/prices`

## Известные отклонения от ТЗ
- Auth middleware закомментирован в `app.ts` (dev-удобство)
- Страница `/stickers` — этикетки Ozon/WB 58×40 с артикулом МП
- README в корне частично устарел (нет marketplace API)
