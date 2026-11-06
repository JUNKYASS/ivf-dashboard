export type StoreId = 'ivf' | 'tk';

export type LabelBandLineStyle = 'solid' | 'dashed';

export type StoreDefinition = {
  id: StoreId;
  name: string;
  shortLabel: string;
  marketplaceArticlePrefix: string;
  ozonStockWarehouseId: string;
  labelBandLineStyle: LabelBandLineStyle;
};

export const STORES: StoreDefinition[] = [
  {
    id: 'ivf',
    name: 'IVANOVOFABRIC',
    shortLabel: 'IVF',
    marketplaceArticlePrefix: '',
    ozonStockWarehouseId: 'СЦ (Коляново) (1020002072018000)',
    labelBandLineStyle: 'solid',
  },
  {
    id: 'tk',
    name: 'ТВОЙКРОЙ',
    shortLabel: 'ТК',
    marketplaceArticlePrefix: '2',
    ozonStockWarehouseId: 'Станкостроителей 1 (1020005036317290)',
    labelBandLineStyle: 'dashed',
  },
];

export function getStoreDefinition(storeId: StoreId): StoreDefinition {
  const store = STORES.find((item) => item.id === storeId);
  if (!store) throw new Error(`Unknown store: ${storeId}`);
  return store;
}

export function isStoreId(value: string): value is StoreId {
  return value === 'ivf' || value === 'tk';
}

export function parseStoreId(value: unknown): StoreId | null {
  if (typeof value !== 'string') return null;
  return isStoreId(value) ? value : null;
}
