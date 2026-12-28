# Tasks

**Task:** `shared-mapping-tk`  
**Complexity:** Level 2  
**Status:** BUILD (implemented)

## Goal

Убрать отдельный `stores/tk/mapping.xlsx` — ТК использует IVF mapping, префикс `2` только в рантайме (парсер, заказы, stock sync уже через `marketplaceArticlePrefix`).

## Checklist

- [x] `sharedMapping.ts` — путь IVF, prefix helpers, удаление legacy tk file
- [x] `buildMappingIndex`, `runGeneration`, orders, config API
- [x] UI: MappingBlock read-only для ТК
- [x] Unit-тест префикса
- [ ] Manual: загрузить mapping только в IVF → generate ТК → артикулы с `2`

## Next

`/reflect` после smoke.