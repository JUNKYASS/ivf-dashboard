# Tasks

**Task:** `prices-input-locks`  
**Complexity:** Level 1  
**Status:** BUILD complete

## Goal

Замок инпутов + точечное обновление поля из Ozon за период шапки карточки.

## Checklist

- [x] `inputLocks` + PATCH
- [x] `applyFamilyAverages` уважает locks
- [x] UI замок 🔓/🔒
- [x] `POST .../families/:key/refresh-input` `{ from, to, field }`
- [x] UI ↻ рядом с замком (поля анализа, не cost/laborCost)
- [x] Тесты prices 14/14, frontend tsc ok

## Notes

Refresh тянет accrual за период (как анализ), общий lock с analyze → 409. Без продаж — 422. Refresh игнорирует lock (явное действие). Обновляет spreads analysis.

## Next

`/reflect`