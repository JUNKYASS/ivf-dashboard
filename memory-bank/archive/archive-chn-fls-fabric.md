# TASK ARCHIVE: CHN fabric code FLS

## METADATA

| Поле | Значение |
|------|----------|
| **Task ID** | `chn-fls-fabric` |
| **Дата** | 2026-12-05 |
| **Сложность** | Level 1 |
| **Статус** | COMPLETED & ARCHIVED |

---

## SUMMARY

У поставщика Чаншу (CHN) появились артикулы с кодом материала **FLS**. Без регистрации кода классификатор отрез/рулон не находил метраж → строки уходили в «Прочее». Добавлен `FLS` в порядок кодов материала и подпись «Флис».

---

## REQUIREMENTS

1. Артикулы `CHN-…-FLS-{метраж}-…` в группе Чаншу.
2. Отрез при длине ≤ 20 м, иначе рулон (существующий порог `FABRIC_CUT_MAX_LENGTH_M`).

---

## IMPLEMENTATION

| Файл | Изменение |
|------|-----------|
| `backend/src/constants.ts` | `FLS` в `FABRIC_MATERIAL_CODE_ORDER` |
| `backend/src/utils/fabricMaterial.ts` | `FLS: 'Флис'`, sort order |
| `frontend/src/utils/fabricMaterial.ts` | то же |
| `backend/src/services/fabricSaleTypeService.test.ts` | `CHN-150230-FLS-8` cut, `-50` roll |

---

## TESTING

- `npm test` (backend): 60/60 на момент архивации.

---

## REFERENCES

- Reflection: `memory-bank/reflection/reflection-chn-fls-fabric.md`
- Аналог: коммит MCFS (`f7edae6`)