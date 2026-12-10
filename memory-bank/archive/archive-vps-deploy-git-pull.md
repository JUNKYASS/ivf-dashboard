# TASK ARCHIVE: VPS deploy syncs compose for .env persist

## METADATA

| Поле | Значение |
|------|----------|
| **Task ID** | `vps-deploy-git-pull` |
| **Дата** | 2026-12-06 |
| **Сложность** | Level 1 |
| **Статус** | COMPLETED & ARCHIVED |
| **Связь** | follow-up к `vps-env-persist` |

---

## SUMMARY

После выката bind-mount ключи всё равно слетали: workflow обновлял только Docker-образ, а `/opt/ivf-dashboard/docker-compose.yml` на VPS оставался без volume. Добавлен `git pull` в deploy и `image` для сервиса `app`.

---

## REQUIREMENTS

1. Каждый автодеплой подтягивает актуальный `docker-compose.yml` (bind-mount `.env`).
2. `docker compose pull` обновляет образ приложения из GHCR.

---

## IMPLEMENTATION

| Файл | Изменение |
|------|-----------|
| `.github/workflows/deploy.yml` | `git pull --ff-only origin main` |
| `docker-compose.yml` | `image: ghcr.io/junkyass/ivf-dashboard:latest` + `build: .` |

---

## TESTING

- Ручная проверка на VPS: `grep '.env:/app/.env' docker-compose.yml` после deploy.

---

## LESSONS LEARNED

- Образ из registry и compose на хосте — разные артефакты; CI должен обновлять оба.
- Ключи не нужно вбивать на каждый deploy — только один раз после починки mount + сохранение в UI.

---

## REFERENCES

- `memory-bank/archive/archive-vps-env-persist.md`
- `memory-bank/reflection/reflection-vps-deploy-git-pull.md`