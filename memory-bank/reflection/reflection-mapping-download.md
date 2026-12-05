# Reflection: mapping-download

**Task ID:** `mapping-download`  
**Дата:** 2026-12-05  
**Сложность:** Level 1

## Что сделано

Скачивание per-store mapping с Settings: GET рядом с POST upload, кнопка ↓ в `FileUploadField` только для серверного файла.

## Что сработало

- Симметрия с upload URL (`/api/config/stores/:storeId/mapping`).
- Опциональный `downloadHref` в `FileUploadField` без затрагивания parser/warehouse upload.
- `stopPropagation` на ссылке — не открывает диалог замены.

## Заметки

- Отдельный route в `config.ts`, не в `api/download` (там только ozon/wb output).
- При выбранном локальном файле до upload скачивание скрыто — логично.