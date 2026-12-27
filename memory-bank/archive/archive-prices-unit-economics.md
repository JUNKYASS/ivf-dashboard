# TASK ARCHIVE: Unit-экономика TK Ozon

## METADATA

| Поле | Значение |
|------|----------|
| **Task ID** | `prices-unit-economics` |
| **Дата начала** | 2026-12-26 |
| **Дата архивации** | 2026-12-28 |
| **Сложность** | Level 3 |
| **Тип** | Feature |
| **Статус** | COMPLETED & ARCHIVED |
| **Страница** | `/prices`, пункт меню «Unit-экономика» |
| **Скоуп** | только TK Ozon. IVF / WB / ЯМ видны, расчёта нет |
| **Commit** | нет. Код локальный, push не запрашивали |

---

## SUMMARY

Страница считает юнит-экономику групп артикулов ТК на Ozon: короткая таблица и широкая модалка с сеткой Excel `TK 15% Расчёт`. Налог УСН доходы минус расходы 15% + НДС 22% с вычетом, минималка 1%. «Анализировать» синхронно тянет каталог, цены карточек и `/v1/finance/accrual/by-day`. Цены в Ozon не пишутся.

После BUILD пользователь закрыл семантику удержаний и UI. Итог этих правок важнее исходного creative: комиссия берётся из начислений, обработка отправления всегда 10 ₽, логистика и последняя миля — средняя по всем отправлениям с услугой, reverse одного отправления — сумма трёх возвратных услуг.

Живой срез 28.11–27.12.2026, кабинет ТК, 441 продажа. `2GT-220120-BZ-33`: цена 13 190, себестоимость 4 257, логистика 483,59, последняя миля 11,16, reverse 27,22, штраф 104,63, обработка 10, чистая 1 050,24, маржа 7,96%.

---

## REQUIREMENTS

### Закрыто

- Роут `/prices`, в меню «Unit-экономика».
- Кабинет ТК + Ozon считает. IVF / WB / ЯМ переключаются, анализ выключен.
- 18 стартовых групп. Ключ без префикса: `GT-220120-BZ-33`, в таблице ТК `2GT-220120-BZ-33`.
- Группу можно добавить вручную.
- Таблица: группа, цена, себестоимость, чистая, маржа.
- Клик открывает модалку. Поля удержаний и цены редактируются, итог пересчитывается на клиенте.
- Анализ за «Последние 30 дней» или «Свой период». Даты в UI `дд.мм.гггг`.
- Ставки УСН, НДС и минималки в карточке заблокированы. Целевая маржа редактируется.
- Стоимость работы вычитается из чистой после налогов и не входит в расходы УСН/НДС.
- Нет себестоимости — чистая `null`. `sales = 0` не затирает inputs.

### Вне скоупа

- IVF, WB, Яндекс Маркет
- Запись цен в Ozon
- Взносы ИП, бухгалтер, реклама

---

## DESIGN DECISIONS

Источник: `memory-bank/creative/creative-prices-unit-economics.md`. Ниже — решения, которые дошли до кода, включая поправки после BUILD.

| Решение | Итог |
|---------|------|
| UI | Таблица + модалка. Мобильные карточки до 900px |
| Хранение | Postgres `prices_tax_profile` + `prices_family`, ключ `(store_id, marketplace, family_key)` |
| Analyze | Синхронный POST. Один анализ на кабинет+МП, повтор — 409. Таймаут клиента 120 с |
| Калькулятор | Дубль FE/BE, эталон Excel 13 000 / 480 → 946,44 / 7,28% / УСН 15% |
| Комиссия | После анализа — средняя из начислений. Декабрь: `(seller − sale_amount) + abs(residual)`, если `sale_amount < seller` и `sale_commission` пустой |
| Цена после анализа | Медиана текущих карточек |
| Обработка отправления | Всегда 10 ₽. Анализ не перезаписывает, пользователь может изменить |
| Логистика и последняя миля | Средняя по отправлениям, где услуга есть, выкуп и невыкуп |
| Reverse | На отправление сумма «Обратная логистика» + «Обработка возвратов, отмен и невыкупов партнёрами» + «Доставка возврата до СЦ партнёрами». Поле = сумма / число продаж |
| Штраф | Сумма / число продаж. В отчёте артикула нет, сверка по ID начисления |
| Разброс | Hover под инпутом: мин, макс, средняя, медиана одной выборки |
| Сохранение инпута | 1,5 с после ввода, flush на blur. PATCH не блокирует поле |

Отклонения от creative:

- Job/poll сняли после замера: месяц ТК ≈ 10 с.
- Комиссия 50% заменена средней из отчётов.
- Ставки налога больше не жёлтые.
- Логистика в инпуте — средняя на отправление, не сумма / продажи.
- Reverse больше не забирает логистику, милю и drop-off невыкупа.

---

## IMPLEMENTATION

### Поток

`PricesPage` → `/api/prices/:storeId/:marketplace` → `pricesRepository` + `ozonUnitEconomicsAnalyzeService` → `ozonAccrualAggregate` → калькулятор `unitEconomics`.

Начисления: `POST /v1/finance/accrual/by-day`. Каталог: `/v3/product/list` + `/v3/product/info/list`. Цены: `/v5/product/info/prices`. Ключи через `getStoreCredentials('tk')`. Без `DATABASE_URL` — 503.

### Правила агрегации

Продажа: `POSTING`, `seller_price > 0`, `sales += quantity`.

Услуги по `type_id`:

- обработка: 16, 17
- логистика: 32, 142, 144
- последняя миля: 29, 98
- reverse: 45, 59, 143, 145
- штраф: 93, 94, 139, привязка по `unit_number`

Логистика, миля, drop-off и reverse копятся по всем отправлениям группы. Пустая delivery невыкупа в reverse не падает.

После анализа, если `sales > 0`:

- `price` = медиана карточек
- `commissionRate` = `commission / seller`
- `acquiringRate` = `|acquiring| / seller`
- `dropoff` = текущее значение или 10
- `logistics` / `lastMile` = среднее выборок отправлений
- `reverse` / `penalty` = сумма / `sales`

### Калькулятор

НДС в цене = `gross × 22/122`. УСН = max(15% × прибыль, 1% дохода без НДС). Чистая = выплата − себестоимость − НДС к уплате − УСН − стоимость работы. Эталон без labor остаётся 946,44.

### Файлы

- `backend/src/services/prices/unitEconomics.ts`, `frontend/src/utils/unitEconomics.ts`
- `backend/src/services/prices/pricesFamily.ts`, `frontend/src/utils/pricesFamily.ts`
- `backend/src/services/prices/ozonAccrualAggregate.ts`
- `backend/src/services/prices/ozonUnitEconomicsAnalyzeService.ts`
- `backend/src/services/prices/pricesRepository.ts`, `pricesService.ts`
- `backend/src/routes/prices.ts`
- `backend/src/db/pool.ts` — схема
- `frontend/src/pages/PricesPage.tsx`
- `frontend/src/components/PricesFamilyDialog.tsx`
- `frontend/src/components/PricesAnalyzeControl.tsx`
- `frontend/src/components/Layout.tsx` — шапка в два ряда
- `docs/features/prices.md`

### API

- `GET /api/prices/:storeId/:marketplace`
- `PATCH /api/prices/:storeId/:marketplace/families/:familyKey`
- `PATCH /api/prices/:storeId/:marketplace/tax` — только `targetMargin`
- `POST /api/prices/:storeId/:marketplace/families`
- `POST /api/prices/:storeId/:marketplace/analyze` `{ from, to, familyKey? }`

---

## TESTING

- Калькулятор: Excel 13 000 / 480 → 946,44. Минималка. Labor после налогов. Пустой dropoff = 10.
- Агрегат: фикстура 15.12, декабрьская комиссия, reverse/penalty/эквайринг одной выборкой, невыкуп кладёт логистику и милю в свои поля, reverse складывает три услуги.
- Backend `npm test` после правок агрегации: 126/126.
- Frontend `tsc --noEmit`.
- Браузер: анализ периода, модалка GT-220120, hover логистики 483,6, ввод комиссии `4` → пауза → `45.5` без потери фокуса. Тестовые значения возвращены.

Сверка руками: Финансы → Экономика магазина → Детализация начислений → По начислениям. Штраф без артикула стыкуется по ID начисления.

---

## LESSONS LEARNED

- `/v3/finance/transaction/list` закрыт с 2026-09-08. Живой источник — by-day.
- Декабрьский `commission` — residual после скидки Ozon, не полная ставка.
- Невыкупленную логистику нельзя класть в reverse: она уже должна сидеть в поле логистики.
- Средняя на отправление и средняя на продажу — разные знаменатели. Для логистики пользователь зафиксировал среднюю на отправление.
- Короткий debounce плюс `disabled` на время PATCH срывает ввод. Сохранение 1,5 с, поле на PATCH не блокировать.
- Месячный analyze ТК укладывается в обычный HTTP. Очередь не нужна, пока период не начнёт стабильно идти дольше ~45 с.

Рефлексия BUILD: `memory-bank/reflection/reflection-prices-unit-economics.md`. Она описывает состояние на момент первого REFLECT. Поздние правки удержаний, drop-off, labor и debounce в неё не входили и зафиксированы здесь.

---

## KNOWN ISSUES / FUTURE

- IVF Ozon: налог 5% + НДС 22%, нужен ответ по себестоимости.
- WB и Яндекс Маркет.
- У TT/LT себестоимость пустая, пока её не введут.
- `avgSellerPrice` и кабинетный штраф в модалке не показаны.
- Лок analyze в памяти процесса.
- Нет DELETE группы.
- Добавление группы в браузере не гоняли: GT-150140 в живую таблицу класть нельзя.
- Взносы ИП и запись цен в Ozon вне этого среза.

---

## REFERENCES

- План: `memory-bank/tasks.md` на момент задачи, затем очищен
- Creative: `memory-bank/creative/creative-prices-unit-economics.md`
- Reflection: `memory-bank/reflection/reflection-prices-unit-economics.md`
- Docs: `docs/features/prices.md`
- Progress: `memory-bank/progress.md`
