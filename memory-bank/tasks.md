# Task: страница «Цены» — юнит-экономика TK Ozon

**Task ID:** `prices-unit-economics`  
**Сложность:** Level 3  
**Статус:** REFLECT готов  
**Скоуп этой итерации:** только **TK Ozon**. IVF / WB / ЯМ — следующими итерациями на той же основе.  
**Creative:** `memory-bank/creative/creative-prices-unit-economics.md`  
**Документация:** `docs/features/prices.md`

## Requirements Analysis

### Core Requirements
- [x] Страница `/prices` в навигации как «Цены»
- [x] Переключатели кабинета и маркетплейса. Сейчас рабочий только TK + Ozon. IVF / WB / ЯМ видны, но выключены
- [x] Список семейств TK. Стартовый набор — 18 семейств
- [x] Можно добавить семейство вручную
- [x] Основная таблица — только ключевые поля
- [x] Клик по семейству открывает модалку с полной сеткой как Excel `TK Расчёт`
- [x] Жёлтые поля редактируются и сразу пересчитывают налог и чистую прибыль
- [x] Средние из отчётов подтягиваются анализом за период
- [x] Цена продажи редактируется; 7% — ориентир
- [x] Налог TK: УСН Д−Р 15% + НДС 22% с вычетом, минималка 1%

### Out of scope
- IVF, WB, Яндекс Маркет
- Запись цен в Ozon
- Взносы ИП, бухгалтер, реклама

## Creative Decisions

### UI
Таблица + широкая модалка. Колонки: семейство, цена, себестоимость, чистая, маржа, режим, период. Период и «Анализировать» на странице. Мобильные карточки до 900px.

### Architecture
Postgres `prices_tax_profile` + `prices_family`. Ключ `(store_id, marketplace, family_key)`. Analyze синхронный: живой TK, месяц ≈ 10 с. Калькулятор на клиенте и сервере, эталон Excel 946.44.

### Algorithm
Средние на продажу семейства. Reverse и штрафы / число продаж. Комиссия 50%, residual не брать. Цена после анализа — медиана текущих карточек. `sales = 0` не затирает inputs.

## Implementation Strategy
1. [x] Калькулятор + ключ семейства + unit-тесты
2. [x] Схема Postgres, репозиторий, сид
3. [x] API CRUD + синхронный analyze
4. [x] Ozon analyze + агрегация
5. [x] Страница, таблица, модалка
6. [x] Браузер: TK, анализ, правка цены
7. [x] Документация

## Testing Strategy
- [x] Калькулятор = Excel 13000 / 480 → 946.44 / 7.28% / УСН 15%
- [x] Минималка при базе < 6.67%
- [x] Парсер семейств GT/TT/LT
- [x] Агрегация на фикстуре начислений
- [x] Browser `/prices`

## Creative Phases Required
- [x] 🎨 UI/UX Design
- [x] 🏗️ Architecture Design
- [x] ⚙️ Algorithm Design

## Checkpoints
- [x] Requirements verified
- [x] Creative phases completed
- [x] Implementation tested
- [x] Documentation updated

## Build Progress
- Калькулятор: `backend/src/services/prices/unitEconomics.ts`, `frontend/src/utils/unitEconomics.ts`
- Схема: `backend/src/db/pool.ts`
- API: `backend/src/routes/prices.ts`
- Страница: `frontend/src/pages/PricesPage.tsx`, `frontend/src/components/PricesFamilyDialog.tsx`
- Backend tests: 119/119
- Браузер 2026-12-27: ноябрь TK, 169 продаж. GT-220120 цена 13190, чистая 1053.99, маржа 7.99%. Правка на 13000 сразу дала 989.27 / 7.61%, затем цена возвращена к медиане.

## Current Status
- Phase: REFLECT complete
- Status: ready for ARCHIVE
- Next: `/archive`
- Follow-up 2026-12-27: стоимость работы после налогов; hover-разброс удержаний; «Нет продаж» только после анализа с нулём продаж; подпись «Мин. налог УСН, %». Backend 123/123, frontend 5/5.

## Reflection Highlights
- **What Went Well**: Excel-эталон 946.44; живой ноябрь 169 продаж; синхронный analyze после замера ≈ 10 с; комиссия 50%, не residual.
- **Challenges**: job/poll заложили рано; методы API сначала попали в `stockSyncApi`; add family в браузере не гоняли.
- **Lessons Learned**: мерить живой период до очереди; комиссию Ozon с декабря не брать из отчёта; reverse делить на продажи.
- **Next Steps**: `/archive`. Дальше IVF на той же схеме. TT/LT ждут себестоимость.

## REFLECT COMPLETE

✅ Implementation thoroughly reviewed
✅ Reflection document created
✅ Lessons learned documented
✅ Process improvements identified
✅ tasks.md updated with reflection status

→ NEXT RECOMMENDED MODE: ARCHIVE MODE
