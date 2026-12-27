# Tech Context

## Стек

| Слой | Технологии |
|------|------------|
| Frontend | React 18, TypeScript, Vite, React Router |
| Backend | Express, TypeScript, Node.js 20+ |
| Данные | XLSX (SheetJS), fast-xml-parser, pdf-lib |
| HTTP | axios |
| Деплой | Docker, docker-compose, nginx |

## Структура репозитория

```
ivf-dashboard/
├── backend/src/
│   ├── app.ts              # Express app factory
│   ├── routes/             # API роуты (config, api, marketplace, prices, stock-sync)
│   ├── services/           # Бизнес-логика
│   │   └── parsers/        # Парсеры по поставщикам
│   ├── middleware/         # Auth, error handler
│   └── constants.ts        # Листы mapping, префиксы поставщиков
├── frontend/src/
│   ├── pages/              # ParserPage, OrdersPage, StickersPage, PricesPage
│   ├── components/         # UI-блоки
│   └── api/client.ts       # HTTP-клиент
├── mapping.xlsx            # Начальный mapping (копируется в storage)
├── docker-compose.yml
└── nginx.conf
```

## API (актуальное)

### Config / Parser
- `GET /api/config`
- `POST /api/config/mapping`
- `POST /api/config/texdesign-url`
- `POST /api/config/thresholds`
- `POST /api/generate`
- `GET /api/download/ozon`
- `GET /api/download/wb`

### Marketplace / Orders
- `GET /api/config/marketplace-api`
- `POST /api/config/marketplace-api`
- `POST /api/marketplace/wb-titles/sync`
- `POST /api/marketplace/ozon-products/sync`
- `POST /api/marketplace/orders/fetch`
- `POST /api/marketplace/stores/:storeId/price-control` — Ozon `visibility: ALL`, WB Excel, Яндекс `offer-prices`. Коридор 7%. Архив `memory-bank/archive/archive-price-control-ozon.md`
- `POST /api/marketplace/stickers/ozon` — PDF этикеток FBS awaiting_deliver
- `POST /api/marketplace/stickers/wb` — PDF стикеров WB на сборке (`confirm` + `waiting` + `supplyId`)

### Stock sync
- `GET /api/stock-sync` — пул, резерв, published, состояние 6 витрин, `runtime.running` и `runtime.scheduledInMs`
- `POST /api/stock-sync/run` — nudge цикла (debounce 35 с)
- `GET/PATCH /api/stock-sync/settings` — авто, интервал, запас, `publish_enabled`, вебхуки
- `POST /api/webhooks/ozon/:secret`, `POST /api/webhooks/ym/:secret/notification` — вне basic auth
- Подробности: `docs/features/stock-sync.md`
- Ozon write требует роль с `/v2/products/stocks`. Read-only ключ читает остатки и не пишет. Проверка: `POST /v1/roles`.
- Ключи из `.env` процесс читает при старте. Ручная правка файла без рестарта backend не подхватывается.

### Prices
- `GET /api/prices/:storeId/:marketplace` — профиль налога, группы артикулов, посчитанный итог
- `PATCH /api/prices/:storeId/:marketplace/families/:familyKey` — поля группы
- `PATCH /api/prices/:storeId/:marketplace/tax` — только `targetMargin`; УСН/НДС/минималка с страницы не меняются
- `POST /api/prices/:storeId/:marketplace/families` — добавить группу артикулов
- `POST /api/prices/:storeId/:marketplace/analyze` `{ from, to, familyKey? }` — синхронный разбор начислений Ozon, все группы или одна. Комиссия — средняя из отчёта, не фиксированные 50%
- Расчёт сейчас только `tk` + `ozon`. Без `DATABASE_URL` — 503. Документация: `docs/features/prices.md`

## Хранилище (runtime)
- `backend/storage/mapping.xlsx` — загруженный mapping
- `backend/storage/output/` — сгенерированные файлы остатков
- `backend/storage/settings.json` — пороги, URL, креды

## Окружение

| Переменная | Описание |
|------------|----------|
| `AUTH_USER` / `AUTH_PASSWORD` | Basic auth (по умолчанию только при `NODE_ENV=production`; в dev выкл.) |
| `AUTH_ENABLED=1` | Включить basic auth и в dev |
| `AUTH_DISABLED=1` | Выключить basic auth даже в production |
| `PORT` | Порт backend (3000) |
| `NODE_ENV` | `production` — отдача статики фронта |
| `DATABASE_URL` | Prod в compose: хост `postgres`. Локально с хоста: `localhost:5433` через `docker-compose.override.yml` (файл не в git). |

## Dev-запуск
```bash
npm install
npm run dev    # backend :3000 + frontend :5173 (proxy /api)
```

## Платформа разработки
- OS: Windows 10
- Shell: PowerShell
- Node: v22.17.0, npm: 10.9.2
