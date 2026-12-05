import path from 'path';

/** Корень репозитория: backend/dist → ../.. ; переопределение для тестов/прода. */
export function resolveEnvFilePath(): string {
  if (process.env.ENV_FILE_PATH?.trim()) {
    return path.resolve(process.env.ENV_FILE_PATH.trim());
  }
  return path.resolve(__dirname, '../../.env');
}