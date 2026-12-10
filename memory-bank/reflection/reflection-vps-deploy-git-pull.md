# Reflection: VPS deploy pulls compose (env persist follow-up)

## Проблема после первого фикса

Bind-mount был в git, но CI только `docker compose pull/up` — на сервере оставался старый `docker-compose.yml` без `./.env:/app/.env`.

## Решение

- `deploy.yml`: `git pull --ff-only origin main` перед compose.
- `docker-compose.yml`: `image: ghcr.io/junkyass/ivf-dashboard:latest` у `app`, чтобы `pull` обновлял приложение, а не только nginx.

## OPS

Один раз на VPS: `git pull`, проверить mount, пересохранить ключи в Settings. Дальше деплои не требуют ручного `.env`.