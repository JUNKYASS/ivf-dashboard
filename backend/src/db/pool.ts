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

CREATE TABLE IF NOT EXISTS stock_items (
  article TEXT PRIMARY KEY,
  title TEXT,
  unit TEXT NOT NULL DEFAULT 'pcs',
  on_hand INTEGER NOT NULL DEFAULT 0,
  buffer INTEGER,
  counted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stock_item_channels (
  article TEXT NOT NULL REFERENCES stock_items(article) ON DELETE CASCADE,
  channel_id TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  mp_ref JSONB,
  card_status TEXT NOT NULL DEFAULT 'missing',
  refs_checked_at TIMESTAMPTZ,
  last_pushed_qty INTEGER,
  last_pushed_at TIMESTAMPTZ,
  last_error TEXT,
  PRIMARY KEY (article, channel_id)
);

CREATE TABLE IF NOT EXISTS stock_channel_settings (
  channel_id TEXT PRIMARY KEY,
  warehouse_id TEXT,
  warehouse_name TEXT
);

CREATE TABLE IF NOT EXISTS stock_sync_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  auto_enabled BOOLEAN NOT NULL DEFAULT false,
  interval_min INTEGER NOT NULL DEFAULT 5,
  default_buffer INTEGER NOT NULL DEFAULT 0,
  publish_enabled BOOLEAN NOT NULL DEFAULT false,
  webhook_secret TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_orders (
  channel_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  line_key TEXT NOT NULL,
  article TEXT NOT NULL,
  qty INTEGER NOT NULL,
  state TEXT NOT NULL,
  mp_status TEXT,
  created_at_mp TIMESTAMPTZ,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  state_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  shipment_applied BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (channel_id, order_id, line_key)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id BIGSERIAL PRIMARY KEY,
  article TEXT NOT NULL,
  delta INTEGER NOT NULL,
  on_hand_after INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stock_sync_runs (
  id BIGSERIAL PRIMARY KEY,
  trigger TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  status TEXT NOT NULL,
  summary JSONB
);

CREATE TABLE IF NOT EXISTS stock_push_log (
  id BIGSERIAL PRIMARY KEY,
  run_id BIGINT REFERENCES stock_sync_runs(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL,
  article TEXT NOT NULL,
  qty INTEGER NOT NULL,
  ok BOOLEAN NOT NULL,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS stock_orders_article_idx ON stock_orders (article);
CREATE INDEX IF NOT EXISTS stock_movements_created_idx ON stock_movements (created_at DESC);
CREATE INDEX IF NOT EXISTS stock_push_log_created_idx ON stock_push_log (created_at DESC);

CREATE TABLE IF NOT EXISTS prices_tax_profile (
  store_id TEXT NOT NULL,
  marketplace TEXT NOT NULL,
  usn_rate NUMERIC NOT NULL,
  vat_rate NUMERIC NOT NULL,
  min_tax_rate NUMERIC NOT NULL,
  target_margin NUMERIC NOT NULL,
  PRIMARY KEY (store_id, marketplace)
);

CREATE TABLE IF NOT EXISTS prices_family (
  store_id TEXT NOT NULL,
  marketplace TEXT NOT NULL,
  family_key TEXT NOT NULL,
  inputs JSONB NOT NULL,
  analysis JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, marketplace, family_key)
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
    console.warn('DATABASE_URL не задан — метки «ждут медиану», синхронизация остатков и страница цен недоступны');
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