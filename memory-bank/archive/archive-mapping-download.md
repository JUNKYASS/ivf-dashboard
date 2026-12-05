# TASK ARCHIVE: Скачивание mapping-файла

## METADATA

| Поле | Значение |
|------|----------|
| **Task ID** | `mapping-download` |
| **Дата** | 2026-12-05 |
| **Сложность** | Level 1 |
| **Статус** | COMPLETED & ARCHIVED |
| **Страница** | `/settings` |

---

## SUMMARY

В блоке «Файл соответствия артикулов (mapping)» добавлена кнопка скачивания (↓) для файла, уже сохранённого на сервере. Имя файла при скачивании — `originalFileName` из настроек кабинета.

---

## REQUIREMENTS

1. Скачать текущий mapping на ПК из UI Settings.
2. Иконка в зоне `FileUploadField` при `has-file`.
3. Per-store (IVF / TK).

---

## IMPLEMENTATION

### Backend

| Файл | Изменения |
|------|-----------|
| `backend/src/routes/config.ts` | `GET /config/stores/:storeId/mapping` → `res.download` с `originalFileName` из `readSettings()` |

### Frontend

| Файл | Изменения |
|------|-----------|
| `frontend/src/api/client.ts` | `downloadMappingUrl(storeId)` |
| `frontend/src/components/FileUploadField.tsx` | проп `downloadHref`; кнопка при `loadedFileName && !file` |
| `frontend/src/components/MappingBlock.tsx` | `storeId`, передача URL |
| `frontend/src/pages/SettingsPage.tsx` | `storeId={store.id}` |
| `frontend/src/styles/global.css` | `.file-upload-wrap.has-download`, `.file-upload-download` |

### Поведение

- Ссылка: `GET /api/config/stores/{ivf|tk}/mapping`
- Локально выбранный, но не загруженный файл — кнопки нет (только «Убрать»).
- 404, если файла нет на диске.

---

## TESTING

| Проверка | Результат |
|----------|-----------|
| `npm run build -w backend` | ✅ |
| `npm run build -w frontend` | ✅ |
| `npm test -w backend` | ✅ 54/54 |
| Ручная: ↓ на Settings | по сценарию пользователя |

---

## LESSONS LEARNED

1. Общий `FileUploadField` — расширять опциональным пропом, не форком.
2. GET/POST на один path — норм для config-ресурса.

---

## REFERENCES

- Reflection: `memory-bank/reflection/reflection-mapping-download.md`
- Смежная унификация upload UI: `memory-bank/archive/archive-warehouse-upload-ui-persist.md`