# Active Context

## Focus

**supplier-copy-gost-density** (Level 2). BUILD complete.

Кнопка «Скопировать арт. поставщика» пишет `140гр ГОСТ`, если плотность из сегмента артикула ≥ 140. Ниже порога строка прежняя.

## Status

Тесты: frontend `fabricMaterial.test.ts` 6/6, backend `npm test` 71/71, `tsc` обоих пакетов exit 0.

Браузер: `/orders` загрузил заказы, кнопка на месте. Клик и буфер не проверены — инструменты браузера отклонил классификатор.

## Latest Changes

- `formatDensityLabel` в `frontend/src/utils/fabricMaterial.ts` и `backend/src/utils/fabricMaterial.ts`
- Тесты обоих форматтеров. Frontend `tsconfig.json` исключает `src/**/*.test.ts`, иначе `tsc` видит `node:test`
- Backend-тест добавлен в скрипт `test`

## Next

`/reflect`
