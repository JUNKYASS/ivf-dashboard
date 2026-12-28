# Memory Bank: Progress

## Общий статус проекта
**Рабочий MVP** — парсер остатков и обработка заказов реализованы и используются.

## Реализованные модули

| Модуль | Статус | Примечание |
|--------|--------|------------|
| Парсер остатков (`/parser`) | ✅ Готово | Galtex, TD, AD, TDL, Logos, TT; фильтр undefined в Ozon; конфиг вынесен в Settings |
| Обработка заказов (`/orders`) | ✅ Готово | Ozon + WB + YM, склад, отрез/рулон, фильтры, фото (кэш WB/Ozon/YM), mobile; настройки в Settings |
| Настройки (`/settings`) | ✅ Готово | mapping, пороги, API keys (Ozon/WB/YM/MPSTATS), кэши WB/Ozon/YM, склад; keys → host `.env` через compose bind-mount |
| Генерация стикеров (`/stickers`) | ✅ Готово | Ozon/WB/YM 58×40 + артикул; сортировка cut→roll→bedding (2026-11-18); YM captions per `boxesLayout`; нераспечатанные |
| Basic Auth | ⚠️ Отключён | Middleware закомментирован |
| Docker деплой | ✅ Готово | docker-compose + nginx |
| Memory Bank | ✅ Инициализирован | 2026-08-09 |
| Живая документация (`docs/`) | 🔄 В процессе | Структура создана |
| Отзывы (`/reviews`) | ✅ Готово | WB live API + Ozon MPSTATS; sync WB в Settings; lookup по артикулу |
| Контроль цен (`/price-control`) | 🔄 Метки «ждут медиану» в Postgres per `ivf`/`tk` | Ozon ALL, тогл «В продаже», снимок в localStorage. Чип «Ждут медиану», колонка toggle |
| Остатки (`/stock-sync`) | ✅ UI BUILD | Живой пуш 1 артикула пройден. Каталог по расцветке, «Выделить все» / «Снять выделение», подсказка на «Подтянуть из каталогов». Публикация и авто выключены. |
| Цены (`/prices`) | ✅ ARCHIVE TK Ozon | 18 семейств, синхронный анализ начислений, модалка Excel. IVF/WB/ЯМ выключены. Архив `archive-prices-unit-economics.md`. |
| CI build 2026-12-11 | ✅ Фикс локально | `POST /config/mapping`: убрано присвоение `req.params.storeId` на роуте без параметра. Деплой — после push |

## Что работает
- Загрузка и скачивание mapping.xlsx (Settings, per-store)
- Настройка порогов по поставщикам
- Генерация ozon/wb stocks (без undefined в артикулах Ozon)
- Fetch заказов с Ozon, WB и Яндекс Маркета (FBS)
- Сопоставление артикулов и группировка
- Фильтр «Все отрезы» / «Все рулоны» + фильтр по поставщикам (ортогонально; Феникс/FNX)
- Фото товаров в заказах (кэш WB/Ozon/YM + lightbox)
- Копирование списков артикулов (с учётом остатков на нашем складе; Galtex natural sort; плотность ≥ 140 → `гр ГОСТ`)
- Загрузка файла остатков нашего склада с персистентным UI
- Генерация этикеток Ozon/WB 58×40: все / нераспечатанные, локальный учёт (`/stickers`)

## Известный технический долг
- README.md устарел (неполный список API)
- `md spec 1.md` / `md spec 2.md` в корне — устаревшие ТЗ
- Auth отключён в dev
- Stickers: ручная термопечать 58×40 @ 100%; 3 длинных SKU → ellipsis (parent task)

## Архив задач

| Дата | Task ID | Архив |
|------|---------|-------|
| 2026-12-13 | `price-control-ozon-filters` | `memory-bank/archive/archive-price-control-ozon-filters.md` |
| 2026-12-12 | `price-control-ozon` | `memory-bank/archive/archive-price-control-ozon.md` |
| 2026-11-18 | `sticker-sort-cut-length` | `memory-bank/archive/archive-sticker-sort-cut-length.md` |
| 2026-09-04 | `stickers-ozon-unprinted-filter` | `memory-bank/archive/archive-stickers-ozon-unprinted-filter.md` |
| 2026-08-25 | `settings-page-consolidation` | `memory-bank/archive/archive-settings-page-consolidation.md` |
| 2026-08-25 | `stickers-label-generation` | `memory-bank/archive/archive-stickers-label-generation.md` |
| 2026-08-22 | `orders-product-images` | `memory-bank/archive/archive-orders-product-images.md` |
| 2026-08-21 | `orders-supplier-filter` | `memory-bank/archive/archive-orders-supplier-filter.md` |
| 2026-08-21 | `orders-filter-buttons-unify-style` | `memory-bank/archive/archive-orders-filter-buttons-unify-style.md` |
| 2026-08-21 | `orders-fabric-type-filter` | `memory-bank/archive/archive-orders-fabric-type-filter.md` |
| 2026-08-21 | `galtex-copy-article-sort` | `memory-bank/archive/archive-galtex-copy-article-sort.md` |
| 2026-08-21 | `warehouse-upload-ui-persist` | `memory-bank/archive/archive-warehouse-upload-ui-persist.md` |
| 2026-08-21 | `parser-ozon-undefined-filter` | `memory-bank/archive/archive-parser-ozon-undefined-filter.md` |
| 2026-08-21 | `orders-mobile-responsive` | `memory-bank/archive/archive-orders-mobile-responsive.md` |
| 2026-08-10 | `orders-fabric-cut-roll` | `memory-bank/archive/archive-orders-fabric-cut-roll.md` |
| 2026-08-10 | `orders-warehouse-stock` | `memory-bank/archive/archive-orders-warehouse-stock.md` |
| 2026-12-06 | `vps-deploy-git-pull` | `memory-bank/archive/archive-vps-deploy-git-pull.md` |
| 2026-12-05 | `chn-fls-fabric` | `memory-bank/archive/archive-chn-fls-fabric.md` |
| 2026-12-05 | `vps-env-persist` | `memory-bank/archive/archive-vps-env-persist.md` |
| 2026-12-05 | `mapping-download` | `memory-bank/archive/archive-mapping-download.md` |

## История инициализации
- **2026-12-25**: VAN — маржа ТК Ozon по фактическим COGS рулонов. Ноябрь 3,64% / НДС 22% 2,80%. Минималка 1%.
- **2026-12-25**: VAN — целевые цены GT под УСН 15% + НДС 22%. Пол 6,67%, запас 10%. Факт продаж ниже карточки.
- **2026-12-25**: VAN — налоговая закладка GT под маржу 10%: ~3,15% цены продавца.
- **2026-12-25**: VAN — GT маржа 10% после УСН от цены с НДС: закладка ~4,45%, чистая 1 482–1 866 ₽/рулон.
- **2026-12-25**: VAN — GT маржа 7% после УСН от цены с НДС: закладка ~3,17%, чистая 927–1 163 ₽/рулон.
- **2026-12-25**: VAN — GT при УСН 5% + НДС 22%: на марже 7% платится минималка 1%, не 5%.
- **2026-12-25**: VAN — GT под 800 ₽ чистыми: целиться в 800 ₽, не в 7%/5%. Цена 220/120 при льготе 12 730.
- **2026-12-25**: VAN — режим под 800 ₽: Д−Р + НДС 22%. При минималке цена 220/120 12 800, при 15% 12 890. НДС 5% и УСН Доходы хуже.
- **2026-12-26**: VAN — Excel юнит-экономики `reports/unit-economics-ozon.xlsx`. Старт 220/120 за 12 200: чистая 885 ₽, маржа 7,25%.
- **2026-12-26**: VAN — в Excel средняя логистика GT-220120 482 ₽. На 12 200 чистая 740 ₽, для 7% цена 12 623.
- **2026-12-26**: VAN — в Excel средняя обратная логистика 95,84 ₽. На 12 200 чистая 673 ₽, для 7% цена 12 871.
- **2026-12-26**: VAN — разъяснение поля «Маржа базы до УСН»: порог минималки 6,67% от дохода без НДС.
- **2026-12-26**: VAN — лист IVF в Excel: продажа 12 420, чистая −141 ₽, маржа −1,13%. На 14 000: 494 ₽ / 3,53%.
- **2026-12-26**: VAN — штраф IVF 372,60 = 3%. Декабрь FBS GT-220120: 100% продаж. Кабинет type 139 за декабрь: 74 500 ₽.
- **2026-12-26**: VAN — обратная логистика GT-220120: IVF ноя 145 / дек 240; ТК ноя 145 / дек 66.
- **2026-12-26**: VAN — IVF себестоимость 3 630. На одинаковых удержаниях ТК выгоднее: 13 000 → 945 vs 869.
- **2026-12-26**: VAN — цена 12 420, удержания TK=IVF 7 087. TK 750 ₽ / 6,04%, IVF 638 ₽ / 5,14%. Лист IVF в сетке TK.
- **2026-12-26**: VAN — лист TK 5%. На 13 000 минималка, чистая 1 007 ₽. TK 15% 946 ₽, IVF 871 ₽.
- **2026-12-26**: VAN — взносы ИП 1%: на Д−Р база прибыль, не оборот. На 13 000 взнос ~11 ₽/рулон. На 15% чистая 937 ₽, на минималке 996 ₽.
- **2026-12-26**: VAN — 60 млн на счёте: лучшая схема TK 5% (~10,59 млн), затем TK 15% (~9,97 млн), IVF (~9,31 млн).
- **2026-12-26**: VAN — 5% vs 15%: не хуже никогда; лучше при базе >6,67%. Взнос 1% разрыв не переворачивает. IVF обгоняет TK 5% около цены 19 500.
- **2026-12-26**: VAN — старт `prices-unit-economics` (Level 3). Схемы: ТК 15%+НДС 22%, IVF 5%+НДС 22%. Интервью.
- **2026-12-27**: PLAN — скоуп срезан до TK Ozon. План в `tasks.md`. Сборка frontend/backend OK. Дальше CREATIVE.
- **2026-12-27**: CREATIVE — UI таблица+модалка, Postgres + job/poll, средние на продажу, комиссия 50%. Документ `creative-prices-unit-economics.md`. Дальше BUILD.
- **2026-12-27**: CREATIVE amend — Docker не был причиной. Замер TK: месяц начислений ≈ 10 с. Analyze синхронный, без job/poll.
- **2026-12-27**: BUILD — `/prices` TK Ozon. Калькулятор Excel 946.44, Postgres, синхронный analyze. Backend tests 119/119. Браузер: ноябрь 169 продаж, правка цены 13000 → чистая 989.27, восстановлена медиана 13190.
- **2026-12-27**: REFLECT — `prices-unit-economics` → `memory-bank/reflection/reflection-prices-unit-economics.md`. Локальный проект остановлен.
- **2026-12-27**: `/prices` — стоимость работы после налогов, разброс удержаний на hover, «Нет продаж» только после анализа с нулём продаж. Эталон 946.44 без labor. Браузер: labor 100 → чистая 1210.57, УСН без изменений.
- **2026-12-27**: `/prices` — подсказка разброса снизу инпута. В «Расчёт» чистая прибыль последняя и выделена. «Режим налога» и «Стоимость работы» из таблицы убраны. Labor 100 на 2GT-150120: 960.34 → 860.34, УСН 169.47.
- **2026-12-27**: `/prices` — разброс reverse/штрафа/эквайринга больше не смешивает события со средней на продажу. LT-8 reverse: возврат 245.25, поле 122.63. После пересчёта avg вне min–max: 0.
- **2026-12-27**: `/prices` — обработка отправления статично 10 ₽, анализ не перезаписывает. GT-220140: отчёт 7.5, поле 10; правка 12 переживает анализ. Все 18 групп = 10.
- **2026-12-27**: `/prices` — reverse 666 в подсказке это средняя на возврат, не на продажу. GT-220120: 20 возвратов, type 59 = 4362, type 32 на невыкупах = 8497, поле 72.1. Подсказка пишет «на возврат» и «на продажу».
- **2026-12-27**: `/prices` — в подсказке reverse и штрафа строка «средняя на продажу». GT-220120: reverse 72.06, штраф 104.63.
- **2026-12-27**: шапка — заголовок «Панель управления / IVF & TK» на первой строке, меню на второй. Мобильное меню по кнопке без изменений.
- **2026-12-27**: `/prices` — логистика и последняя миля по всем отправлениям, reverse = сумма трёх возвратных услуг по отправлению, обработка статично 10. GT-220120: логистика 533.25, миля 11.04, reverse 27.22, чистая 1015.72.
- **2026-12-27**: `/prices` — в инпут логистики и мили идёт средняя по всем отправлениям, не сумма / продажи. GT-220120: логистика 483.59.
- **2026-12-28**: `/prices` — сохранение инпута через 1.5 с после ввода, поле не блокируется на PATCH, фокус не слетает.
- **2026-12-28**: ARCHIVE — `prices-unit-economics` → `memory-bank/archive/archive-prices-unit-economics.md`.
- **2026-12-28**: `/prices` — комиссия qty>1. Residual 272.2 на 5 шт не умножается; декабрьская полная комиссия 345 ₽ = 23%. Карточка `2LT-240105-MCFS-1`: 77 → 23. Тесты prices 21/21.
- **2026-12-28**: `/prices` — логистика и миля qty>1. 290/5=58, 132/3=44, инпут 51. Миля 14.5. Тесты prices 22/22.
- **2026-12-20**: BUILD — `stock-sync-central` — схема, адаптеры, цикл dry-run, UI `/stock-sync`. Тесты 105/105.
- **2026-12-20**: живой пуш 1 артикула — WB и ЯМ = 28. Ozon отказ: ключ Admin read only. WB read-back ждёт до ~4 с.
- **2026-12-20**: ключ Ozon заменён на Admin. Повторный пуш: Ozon present 31 / reserved 3, WB 28, ЯМ 28. Публикация оставлена выключенной.
- **2026-12-20**: REFLECT — `stock-sync-central` → `memory-bank/reflection/reflection-stock-sync-central.md`
- **2026-12-20**: CREATIVE — UI остатков: clay-input, две колонки кабинетов, копирование артикула, Excel в попапе → BUILD
- **2026-12-20**: BUILD — UI остатков. Группировка 2/2, `tsc` frontend ✅. Браузер: `/stock-sync` и настройки. Dev перезапущен.
- **2026-12-20**: BUILD — в колонках IVF и ТК витрины Ozon, WB, ЯМ столбиком.
- **2026-12-20**: BUILD — шапка колонок только IVF/ТК, удаление иконкой.
- **2026-12-20**: BUILD — тоглы витрин, иконка обновления карточек, confirm удаления, аккордеон добавления, Excel или каталог.
- **2026-12-20**: BUILD — Excel и каталог внутри аккордеона, после обновления страницы он закрыт.
- **2026-12-20**: BUILD — цвет подписи пересчёта и выделенный блок «Добавить артикул».
- **2026-12-20**: BUILD — синхронизация показывает отсчёт и «Идёт цикл»; dry-run объясняет, как включить публикацию. Тесты UI 9/9, stock backend 13/13. Браузер: подсказка, «Идёт цикл», «Старт через 15 с», итог проверки. Публикация не включалась.
- **2026-12-20**: BUILD — итог синхронизации во всплывающей подсказке справа сверху, 5 секунд или пока курсор на кнопке. Подсказка кнопки гаснет после клика. Тексты над таблицей и над «Добавить артикул» убраны. Тесты UI 11/11.
- **2026-12-20**: BUILD — наведение на «Синхронизировать сейчас» снова показывает подсказку кнопки. Итог проверки больше не подменяет её после 5 секунд.
- **2026-12-20**: BUILD — подсказка «Обновить карточки» прячется после нажатия. Итог справа сверху и подсказка кнопки могут висеть одновременно. После обновления карточек справа сверху «Карточки обновлены».
- **2026-12-20**: BUILD — «Подтянуть из каталогов»: пояснение списка и алфавит по колонкам. В браузере 336 артикулов, первая колонка DC-145210… по порядку. В таблицу ничего не добавлял.
- **2026-12-24**: BUILD — каталог по расцветке после последнего дефиса, кнопки «Выделить все» и «Снять выделение». Тест 2/2, `tsc` frontend ✅. В браузере 10 артикулов `bananizeleniy` подряд; снятие выделения обнуляет 336, выделение возвращает все. В таблицу ничего не добавлял.
- **2026-12-24**: BUILD — подсказка на «Подтянуть из каталогов». Тесты UI 8/8. В браузере попап при наведении, после клика прячется. В таблицу ничего не добавлял.
- **2026-12-13**: ARCHIVE — `price-control-ozon-filters` — весь кабинет Ozon, тогл «В продаже», снимок в localStorage, акции с кнопки сняты
- **2026-12-12**: ARCHIVE — `price-control-ozon` — Ozon ALL, WB Excel, Яндекс только цены кабинета
- **2026-12-10**: BUILD — таблица контроля цен в `clay-card`, как таблица заказов
- **2026-12-10**: BUILD — компактные карточки цен и копирование артикула в буфер
- **2026-12-10**: BUILD — колонки «Товар» и одно «Отклонение». IVF 762: завышено 22, без ограничения 0
- **2026-12-10**: BUILD — `price-control-ozon` — страница, API, тесты 68/68. IVF 762: завышено 22, без ограничения 12. ТК: завышено 39
- **2026-12-10**: CREATIVE — `price-control-ozon` — одна таблица, фон строки, сводка-фильтр → BUILD
- **2026-12-10**: PLAN — `price-control-ozon` (Level 3), порог 7%
- **2026-12-10**: VAN — `price-control-ozon` (Level 3). Страница контроля цен Ozon, кабинеты IVF/ТК.
- **2026-12-06**: ARCHIVE — `vps-deploy-git-pull` — git pull в deploy, GHCR image в compose
- **2026-12-05**: ARCHIVE — `chn-fls-fabric` — код материала FLS (Чаншу), отрез/рулон
- **2026-12-05**: ARCHIVE — `vps-env-persist` — bind-mount `.env` на VPS, `resolveEnvFilePath`, tests
- **2026-12-05**: ARCHIVE — `mapping-download` — скачивание mapping на Settings (GET + иконка ↓)
- **2026-11-18**: ARCHIVE — `sticker-sort-cut-length` — sort cut/roll/bedding + YM `boxCaptions` per `boxesLayout`
- **2026-09-05**: BUILD — `reviews-average-rating-page` фазы A–C — article→nmId fallback, live WB rating, UX, tests 26/26 → REFLECT
- **2026-09-04**: BUILD — `stickers-ozon-unprinted-filter` — split UI + local printed labels Ozon/WB
- **2026-08-25**: ARCHIVE — `settings-page-consolidation`
- **2026-08-25**: REFLECT — `settings-page-consolidation` — MappingBlock → FileUploadField
- **2026-08-25**: BUILD — `settings-page-consolidation` — `/settings`, MarketplaceApiBlock split, build OK → REFLECT
- **2026-08-25**: BUILD amend — WB стикеры: skip `canceled_by_client` / пустой supply (CHN-… призрак)
- **2026-08-25**: REFLECT — `stickers-label-generation` — 3 длинных SKU = ellipsis; → ARCHIVE
- **2026-08-25**: BUILD — `stickers-label-generation` — live Ozon 27×58×40, WB 5 PDF → REFLECT
- **2026-08-25**: CREATIVE — `stickers-pdf-layout` Option 2 (полоса 9 мм, contain, wrap≤2) → BUILD
- **2026-08-25**: PLAN — `stickers-label-generation` — WB PNG→pdf-lib, caption locked → CREATIVE
- **2026-08-25**: VAN — `stickers-label-generation` (Level 3) → PLAN
- **2026-08-09**: VAN init — Memory Bank создан
- **2026-08-21**: ARCHIVE — warehouse upload UI persist, parser ozon filter, mobile-responsive
- **2026-08-21**: BUILD — `galtex-copy-article-sort`
- **2026-08-21**: VAN → PLAN → BUILD → REFLECT — `orders-fabric-type-filter`
- **2026-08-21**: ARCHIVE — `orders-fabric-type-filter` + `galtex-copy-article-sort`
- **2026-08-21**: VAN — `orders-supplier-flat-cut-roll-sort` (Level 1) — flat list + sort cut→roll
- **2026-08-21**: CANCEL — `orders-supplier-flat-cut-roll-sort` (отменена, код не трогали)
- **2026-08-21**: VAN — `orders-supplier-filter` (Level 2) — supplier + cut/roll orthogonal filters → PLAN
- **2026-08-21**: PLAN — `orders-supplier-filter` — orthogonal filters locked, CREATIVE skip → BUILD
- **2026-08-21**: PLAN amend — `orders-supplier-filter` + Феникс (`FNX`/`fenix`) в каталог и constants
- **2026-08-21**: BUILD — `orders-supplier-filter` — dual filters + FNX, FE/BE build OK → REFLECT
- **2026-08-21**: REFLECT — `orders-supplier-filter` → ARCHIVE
- **2026-08-21**: VAN+BUILD — `orders-filter-buttons-unify-style` (единый стиль кнопок фильтров)
- **2026-08-21**: ARCHIVE — `orders-supplier-filter` + `orders-filter-buttons-unify-style`
- **2026-08-21**: VAN research — product images (не в order API)
- **2026-08-21**: PLAN — `orders-product-images` — cache+button (WB Phase A, Ozon Phase B) → BUILD
- **2026-08-21**: BUILD — `orders-product-images` — WB+Ozon image cache + thumbs, builds OK → REFLECT
- **2026-08-22**: REFLECT — `orders-product-images` + lightbox по клику на thumb → ARCHIVE
- **2026-08-22**: ARCHIVE — `orders-product-images`
