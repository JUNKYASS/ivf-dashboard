import pg from 'pg';

let pool: pg.Pool | null = null;
let schemaReady = false;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getPool(): pg.Pool {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error('DATABASE_URL не задан');
  }
  if (!pool) {
    pool = new pg.Pool({ connectionString: url });
  }
  return pool;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS price_median_watch (
  store_id TEXT NOT NULL,
  marketplace TEXT NOT NULL,
  offer_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, marketplace, offer_id)
);
`;

function formatDbBootstrapError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/** Не валит процесс: без Postgres остальной API живёт, метки медианы — 503. */
export async function ensureSchema(): Promise<void> {
  if (schemaReady) return;
  if (!isDatabaseConfigured()) {
    console.warn('DATABASE_URL не задан — метки «ждут медиану» недоступны');
    return;
  }
  try {
    await getPool().query(SCHEMA_SQL);
    schemaReady = true;
  } catch (error) {
    console.warn(
      `PostgreSQL недоступен (${formatDbBootstrapError(error)}). `
        + 'Метки «ждут медиану» отключены. Локально: docker compose up -d postgres',
    );
  }
}