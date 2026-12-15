import fs from 'fs';
import dotenv from 'dotenv';
import { resolveEnvFilePath } from './envFilePath';

const SKIP_EMPTY_KEYS = new Set(['DATABASE_URL', 'PORT', 'NODE_ENV']);

/**
 * .env на хосте (bind-mount в /app/.env) — в основном ключи маркетплейсов.
 * Пустой DATABASE_URL= в файле не должен затирать значение из docker-compose `environment`.
 * Переменные, уже заданные оркестратором, не перезаписываем.
 */
export function loadEnvFile(): void {
  const envPath = resolveEnvFilePath();
  if (!fs.existsSync(envPath)) return;

  const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    if (SKIP_EMPTY_KEYS.has(key) && !value.trim()) continue;
    if (process.env[key] !== undefined) continue;
    process.env[key] = value;
  }
}