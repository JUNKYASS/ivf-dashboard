# Reflection: persist marketplace API keys on VPS

## Что сработало

- Корень — ephemeral FS контейнера vs `env_file` только при старте; bind-mount `./.env:/app/.env` решает без смены UX Settings.
- `resolveEnvFilePath()` убрал расхождение `index.ts` (`../../.env`) и `marketplaceEnvService` (`../../../.env`).

## Уроки

- В Docker всегно проверять: куда пишет runtime-config и что переживает `force-recreate`.
- `touch .env` на хосте до первого mount — иначе Docker создаёт каталог.

## Follow-up

- Однократно пере-сохранить ключи на VPS после выката compose с mount.