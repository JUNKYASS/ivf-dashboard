import type { StoreId } from '../stores/registry';
import { STORES } from '../stores/registry';
import { ensureSchema, getPool, isDatabaseConfigured } from '../db/pool';

/** Каждый кабинет (`ivf`, `tk`) и маркетплейс — отдельные записи (PK store_id + marketplace + offer_id). */
export const MEDIAN_WATCH_STORE_IDS = STORES.map((store) => store.id);

export type MedianWatchMarketplace = 'ozon' | 'wb' | 'ym';

const ALLOWED_MARKETPLACES = new Set<MedianWatchMarketplace>(['ozon', 'wb', 'ym']);

export class MedianWatchStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MedianWatchStorageError';
  }
}

export function assertMedianWatchMarketplace(value: string): MedianWatchMarketplace {
  if (ALLOWED_MARKETPLACES.has(value as MedianWatchMarketplace)) {
    return value as MedianWatchMarketplace;
  }
  throw new MedianWatchStorageError('Метки медианы доступны для Ozon, Wildberries и Яндекс Маркета');
}

function requireDatabase(): void {
  if (!isDatabaseConfigured()) {
    throw new MedianWatchStorageError('База данных не настроена (DATABASE_URL)');
  }
}

export async function listMedianWatch(
  storeId: StoreId,
  marketplace: MedianWatchMarketplace,
): Promise<string[]> {
  requireDatabase();
  await ensureSchema();
  const { rows } = await getPool().query<{ offer_id: string }>(
    `SELECT offer_id FROM price_median_watch
     WHERE store_id = $1 AND marketplace = $2
     ORDER BY offer_id`,
    [storeId, marketplace],
  );
  return rows.map((row) => row.offer_id);
}

export async function setMedianWatchActive(
  storeId: StoreId,
  marketplace: MedianWatchMarketplace,
  offerId: string,
  active: boolean,
): Promise<string[]> {
  requireDatabase();
  await ensureSchema();
  const trimmed = offerId.trim();
  if (!trimmed) {
    throw new MedianWatchStorageError('Пустой артикул');
  }

  if (active) {
    await getPool().query(
      `INSERT INTO price_median_watch (store_id, marketplace, offer_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (store_id, marketplace, offer_id) DO NOTHING`,
      [storeId, marketplace, trimmed],
    );
  } else {
    await getPool().query(
      `DELETE FROM price_median_watch
       WHERE store_id = $1 AND marketplace = $2 AND offer_id = $3`,
      [storeId, marketplace, trimmed],
    );
  }

  return listMedianWatch(storeId, marketplace);
}