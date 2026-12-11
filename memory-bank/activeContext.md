# Active Context

## Focus

**price-control-ozon** — Яндекс: только `POST /v2/businesses/{id}/offer-prices` (`value` и `minimumForBestseller`). Без обхода магазинов и без карточек. WB по-прежнему из Excel.

ГОСТ в копировании артикула поставщика (`supplier-copy-gost-density`) собран и ждёт `/reflect`.

## Status

Тесты: frontend `fabricMaterial.test.ts` 6/6, backend `npm test` 71/71, `tsc` обоих пакетов exit 0.

Браузер: `/orders` загрузил заказы, кнопка на месте. Клик и буфер не проверены — инструменты браузера отклонил классификатор.

## Latest Changes

- `formatDensityLabel` в `frontend/src/utils/fabricMaterial.ts` и `backend/src/utils/fabricMaterial.ts`
- Тесты обоих форматтеров. Frontend `tsconfig.json` исключает `src/**/*.test.ts`, иначе `tsc` видит `node:test`
- Backend-тест добавлен в скрипт `test`

## Next

`/reflect`
