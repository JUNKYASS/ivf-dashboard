# TASK ARCHIVE: Persist marketplace API keys on VPS

## METADATA

| Поле | Значение |
|------|----------|
| **Task ID** | `vps-env-persist` |
| **Дата** | 2026-12-05 |
| **Сложность** | Level 1 |
| **Статус** | COMPLETED & ARCHIVED |

---

## SUMMARY

После деплоя на VPS сбрасывались API-ключи (YM IVF, Ozon TK и др.): UI писал `.env` внутри контейнера, а `docker compose up --force-recreate` поднимал процесс снова только с хостовым `env_file`. Bind-mount хостового `.env` + единый путь чтения/записи — ключи переживают выкаты.

---

## REQUIREMENTS

1. Сохранение ключей из Settings должно попадать в `/opt/ivf-dashboard/.env` на VPS.
2. Обычный CI deploy (`pull` + `force-recreate`) не должен затирать ключи.
3. Локальная разработка без регрессий.

---

## IMPLEMENTATION

| Файл | Изменение |
|------|-----------|
| `docker-compose.yml` | `volumes: ./.env:/app/.env` |
| `backend/src/envFilePath.ts` | **новый** — `resolveEnvFilePath()`, опционально `ENV_FILE_PATH` |
| `backend/src/index.ts` | dotenv через `resolveEnvFilePath()` |
| `backend/src/services/marketplaceEnvService.ts` | `writeEnvUpdates` → тот же путь |
| `backend/src/services/marketplaceEnvService.test.ts` | **новый** — persist IVF YM, TK Ozon, `ENV_FILE_PATH` |
| `backend/package.json` | тест в `npm test` |

Deploy workflow (`.github/workflows/deploy.yml`) `.env` не трогает — только образ и recreate.

---

## TESTING

- `npm test` — `marketplaceEnvService.test.ts`: 3/3 pass (полный backend suite 59/59 на момент архивации).

---

## OPS (VPS, один раз после выката)

```bash
cd /opt/ivf-dashboard
test -f .env || touch .env
docker compose pull && docker compose up -d
# Settings → сохранить ключи; проверка: grep YM_API_TOKEN .env
```

Дальнейшие деплои: `.env` вручную не обновлять, только при ротации токенов.

---

## LESSONS LEARNED

- `env_file` в Compose ≠ файл внутри контейнера для записи приложения.
- Персистентные секреты: bind-mount или named volume, не слой образа.

---

## REFERENCES

- Reflection: `memory-bank/reflection/reflection-vps-env-persist.md`
- Related: Settings / `MarketplaceApiBlock` («Ключи сохранены в .env»)