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
