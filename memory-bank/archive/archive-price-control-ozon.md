# TASK ARCHIVE: Контроль цен

## METADATA

| Поле | Значение |
|------|----------|
| **Task ID** | `price-control-ozon` |
| **Дата начала** | 2026-12-10 |
| **Дата архивации** | 2026-12-12 |
| **Сложность** | Level 3 |
| **Тип** | Feature |
| **Статус** | COMPLETED & ARCHIVED |
| **Страница** | `/price-control` |
| **Commit** | нет. Код локальный, push не запрашивали |

---

## SUMMARY

Страница «Контроль цен»: кабинет IVF или ТК, один маркетплейс за нажатие «Анализ цен». Коридор в копейках: `min <= price <= round(min * 1.07)`. Строки внутри коридора скрыты. Цены никуда не пишутся.

Исходный план был только Ozon. По ходу добавились Wildberries (Excel, без API) и Яндекс Маркет (один метод цен кабинета). Фильтр «только готовые к продаже» снят на Ozon и на Яндексе.

Живой IVF после снятия фильтра Ozon: проверено 2344, занижена 0, завышена 746, нет ограничения 9, ~0,9 с. Яндекс IVF: 2343 цены, ~3,4 с. WB: вселенная = строки загруженного Excel.

---

## REQUIREMENTS

### Закрыто

- Роут `/price-control`, пункт меню «Контроль цен».
- Один кабинет за запрос: IVF или ТК. Ключи с сервера, `getStoreCredentials`.
- Кнопка анализирует только выбранный маркетплейс: `ozon` | `wb` | `ym`.
- Записи цен нет. Фонового опроса нет.
- Коридор включительно, верх `Math.round(minK * 1.07)`.
- `price < min` → `low`. Выше верха → `high`. `min <= 0` или `price <= 0` → `no_limit`.
- `ok` в ответ не попадает. Сортировка: `low`, `high` по модулю отклонения убыванием, `no_limit` по `offerId` `localeCompare('ru')`.
- Ozon: предельная `price.price`, ограничение `price.min_price`. `marketing_seller_price` не читаем. Выборка `visibility: ALL`.
- WB: обе цифры из Excel. «Цена со скидкой» и колонка, которая начинается с «Текущая минимальная цена для применения скидки по автоакции» (не «Новая…»). Скобки с днями отрезаются. Ключ — «Артикул продавца», SKU — «Артикул WB». Первый дубль артикула побеждает. `0` и пусто → `no_limit`.
- Яндекс: «Ваша цена» = `price.value`, минимум для акций = `price.minimumForBestseller`. Один `POST /v2/businesses/{businessId}/offer-prices`. Магазины FBS/FBY/DBS не обходим, карточки товаров не качаем.
- UI: колонка «Товар» (артикул, имя до 30 символов, `title`, SKU), одно «Отклонение» (рубли и процент). `no_limit` — тире. Копирование артикула. Результаты в `clay-card`. До 900px карточки вместо таблицы. Сводка-фильтр на клиенте. Смена кабинета сбрасывает результат.

### Снято по ходу

- «Только товары в продаже» / `IN_SALE` / `PUBLISHED`. Пользователь убрал ограничение.
- WB Prices API. Минимума автоакции в ответе нет, квота 429. Источник — Excel.
- Имена и SKU Яндекса. Ради них нужен `offer-mappings`. Артикула достаточно.

---

## DESIGN DECISIONS

Источник UI: `memory-bank/creative/creative-price-control.md`.

| Решение | Итог |
|---------|------|
| Список | Одна таблица, фон строки, сводка-фильтр. Три таблицы и drill-down отклонены |
| Подсветка | `low` orange 16%, `high` red 16%, `no_limit` gray 16%, `color-mix` и системные токены |
| `StatusBadge` | Не используем. Он про парсер |
| Классификатор | Один `classifyOzonPrice` на три источника |
| WB | Excel на странице, только когда выбран WB. Плейсхолдер «Цены WB». Без файла кнопка выключена. Файл живёт при смене кабинета |
| Яндекс | `minimumForBestseller` — это минимум 7950 на эталоне `GT-220110-PP-33-PositiveDeepGrey2`, хотя в доке поле про бестселлеры. `discountBase` — зачёркнутая, не цена продажи |
| Потолок страниц | Ozon 20×1000, Яндекс 100×200. Дальше явная ошибка на русском |

Порог на VAN был 8%, на PLAN стал 7%.

---

## IMPLEMENTATION

`POST /api/marketplace/stores/:storeId/price-control`, multer `upload.single('file')`.

- Ozon и Яндекс: JSON `{ marketplace }`.
- WB: multipart `marketplace=wb` + `file`. Нет файла → 400 «Загрузите Excel с минимальными ценами».
- Чужой marketplace → 400. Нет ключа Ozon или YM у кабинета → 400. WB токен не нужен.

Классификация:

```ts
const priceK = Math.round(price * 100);
const minK = Math.round(minPrice * 100);
if (priceK <= 0 || minK <= 0) return 'no_limit';
if (priceK < minK) return 'low';
const upperK = Math.round(minK * 1.07);
if (priceK > upperK) return 'high';
return 'ok';
```

Эталоны: Ozon `CHN-150230-OXF600D-10-n-70-multicam` 5100/4630 → `high` (верх 4954.10). Яндекс 12952/7950 → `high` (верх 8506.50). Граница: 1070/1000 `ok`, 1070.01/1000 `high`.

Ozon: `fetchOzonPrices` → `POST /v5/product/info/prices`, `filter.visibility = ALL`, cursor, limit 1000. Имена только для строк результата, `POST /v3/product/info/list`. Сбой имён анализ не роняет.

Яндекс: `fetchYmBusinessId` через `GET /v2/campaigns`, затем пагинация `offer-prices` пустым телом, limit 200, `pageToken`. Заголовок `Api-Key`. Дубли `offerId`: первый побеждает. Нет min или цены → 0 → `no_limit`.

WB: `parseWbPriceSheet` / `analyzeWbPrices`. Заголовки trim, схлоп пробелов, lower case. Имя из кэша названий WB, если кэш есть. Ошибка кэша оставляет `name: null`.

`totalInSale` считает все разобранные артикулы, включая скрытые `ok`.

### Файлы

Новые:

- `backend/src/services/priceControlService.ts` — классификатор, сборка, Ozon
- `backend/src/services/priceControlService.test.ts`
- `backend/src/services/wbPriceControlService.ts` и `.test.ts`
- `backend/src/services/ymPriceControlService.ts` и `.test.ts`
- `frontend/src/pages/PriceControlPage.tsx`

Менялись:

- `backend/src/routes/marketplace.ts` — POST, ветки ozon / wb / ym
- `backend/package.json` — три теста в скрипт `test`
- `frontend/src/App.tsx`, `frontend/src/components/Layout.tsx`
- `frontend/src/api/client.ts` — `analyzePrices(storeId, marketplace, file?)`. WB = FormData без своего `Content-Type`
- `frontend/src/types.ts` — `marketplace: 'ozon' | 'wb' | 'ym'`
- `frontend/src/styles/global.css` — строки, сводка, ширина поля файла

Не трогали: парсер, заказы, стикеры, запись цен `/v1/product/import/prices`.

Пакет `xlsx` уже был в backend. Новый зависимости не добавляли.

---

## TESTING

Unit (`node:test` + `tsx`):

- Равенство min и price, граница верха, +1 копейка `high`, −1 копейка `low`.
- 5100/4630 `high`. Ноль, пусто, отрицательные → `no_limit`.
- Сортировка групп. `ok` выкидывается, в `totalInSale` остаётся.
- WB: скобки `1800 (осталось 16 дней)` → 1800, дубль артикула, нет колонки «Цена со скидкой» бросает, 11864/7865 `high`, min 0 → `no_limit`.
- Яндекс: 12952/7950 `high`, 1000/1000 скрыт, min 0 и нет цены → `no_limit`, `marketplace: ym`.

Отдельного теста на строку `visibility: ALL` нет: это тело запроса, классификатор тот же.

Браузер, `http://localhost:5173/price-control`:

- Ozon IVF после `ALL`: 2344 / 0 / 746 / 9, ~871 мс, баннера нет.
- Раньше `IN_SALE`: IVF 762 (завышена 22, без ограничения 12), ТК завышена 39.
- Яндекс IVF: 2343, low 31, high 2047, no_limit 157, ~3,4 с. Эталон 12952 vs 7950 в таблице.
- WB по файлу шаблона: 99 проверено, high 71, в коридоре 19 скрыты, no_limit 9. `CHN-150130-M-FLS-5-darkblue` 8000 vs 1930 `high`.
- Фильтр сводки, сброс при смене кабинета, карточки на 390px, копирование артикула.

Живой Ozon в unit-тест не входит.

---

## LESSONS LEARNED

- Коридор один. Источник цены разный: Ozon `price`/`min_price`, WB две колонки Excel, Яндекс `value`/`minimumForBestseller`.
- Статус «готов к продаже» у Яндекса живёт на магазине и в метод цен не входит. Обход FBS/FBY/DBS был только ради `PUBLISHED` и съедал ~8,5 с из ~10. После отказа от статуса остался общий прайс.
- «Три магазина» внутри кабинета Яндекса и «три маркетплейса» на странице — разные контуры. Кнопка всегда читает один маркетплейс.
- Имя поля в кабинете сверять на эталонном артикуле до кода. `minimumForBestseller` в доке про бестселлеры, на товаре это минимум 7950.
- Карточки товара ради имени не качать, пока не измерено, что это дёшево. На Яндексе имена убрали.
- Минимума автоакции WB в публичном Prices API нет. Excel оказался единственным источником, и заодно снял 429.
- WB и Яндекс в исходную оценку Level 3 не входили.

---

## FUTURE CONSIDERATIONS

- Каталог Ozon больше 20×1000 упрётся в текст «Ozon вернул слишком много страниц цен».
- Имена Яндекса пустые: в строке только артикул.
- ТК: нет `TK_YM_API_TOKEN` или ключей Ozon → 400 на соответствующем маркетплейсе. WB токен не нужен.
- Запись цен и массовое исправление коридора не делались.
- Код не закоммичен.

---

## REFERENCES

- Рефлексия: `memory-bank/reflection/reflection-price-control-ozon.md`
- Creative UI: `memory-bank/creative/creative-price-control.md`
- Стиль: `memory-bank/style-guide.md`
- Endpoint: `memory-bank/techContext.md`
