# Active Context

## Focus

**ci-config-storeid-type** (Level 1). Сборка Docker в Actions падала на `tsc`. Фикс в `backend/src/routes/config.ts`, локальный `tsc` зелёный. На сервер уедет после commit + push.

Предыдущая задача **price-control-ozon** (Level 3) всё ещё ждёт `/reflect`.

Страница `/price-control`. Коридор: `min_price <= price.price <= round(min * 1.07)` в копейках.

## Status

Живой прогон: IVF 762 товара, завышена 22, без ограничения 12, занижена 0. ТК завышена 39, без ограничения 0. Тесты бэкенда 68/68.

## Latest Changes

- `priceControlService` + `POST /api/marketplace/stores/:storeId/price-control`
- `PriceControlPage`: сводка-фильтр, фон строки, компактные карточки до 900px, копирование артикула, результаты в `clay-card`
- Vite: `API_PROXY_TARGET`, по умолчанию `http://localhost:3000`

## Next

`/reflect`
