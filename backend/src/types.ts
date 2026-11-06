import path from 'path';

export type ThresholdValue = {
  threshold: number;
  remain: number;
};

export type MappingFileInfo = {
  storedFileName: string;
  originalFileName: string;
  uploadedAt: string;
} | null;

export type AppConfig = {
  texdesignUrl: string;
  texdesignEnabled: boolean;
  warehouseStockEnabled: boolean;
  thresholds: Record<string, ThresholdValue>;
  mappingFile: MappingFileInfo;
};

export type StockRow = [string, string | undefined, number];

export type OzonRow = {
  'Название склада (идентификатор склада)': string;
  Артикул: string;
  'Название товара': string;
  'Доступно на складе, шт': number;
};

export type WbRow = {
  Баркод: string;
  Количество: number;
};

export type SupplierStatus =
  | 'pending'
  | 'skipped'
  | 'processing'
  | 'success'
  | 'error';

export type GaltexSlotStatus = {
  key: string;
  label: string;
  status: SupplierStatus;
  message?: string;
  count?: number;
};

export type SupplierResult = {
  status: SupplierStatus;
  message?: string;
  count?: number;
  galtexSlots?: GaltexSlotStatus[];
};

export type GenerateResponse = {
  suppliers: Record<string, SupplierResult>;
  files: {
    ozon: string | null;
    wb: string | null;
  };
  hasOutput: {
    ozon: boolean;
    wb: boolean;
  };
  outputGeneratedAt: string | null;
};

export type StoreId = 'ivf' | 'tk';

export type MarketplaceOrderLine = {
  marketplace: 'ozon' | 'wb' | 'ym';
  postingNumber: string;
  marketplaceArticle: string;
  productTitle: string | null;
  imageUrl: string | null;
  quantity: number;
};

export type RawOrderLine = MarketplaceOrderLine & {
  storeId: StoreId;
};

export type WarehouseStockFileInfo = {
  originalFileName: string;
  uploadedAt: string;
  entryCount: number;
};

export type WarehouseStockStatus = {
  exists: boolean;
  file: WarehouseStockFileInfo | null;
};

export type FabricSaleType = 'cut' | 'roll';

export type OrderRow = {
  storeId: StoreId;
  marketplaceArticle: string;
  productTitle: string | null;
  imageUrl: string | null;
  supplierArticle: string | null;
  quantity: number;
  warehouseStock: number;
  fabricSaleType: FabricSaleType | null;
  postingNumbers: string[];
};

export type OrderGroup = {
  key: string;
  title: string;
  positionCount: number;
  totalQuantity: number;
  rows: OrderRow[];
  copyMarketplaceArticles: boolean;
};

export type MarketplaceFetchStatus = {
  status: 'success' | 'error';
  message?: string;
  positionCount?: number;
};

export type StoreMarketplaceStatus = {
  ozon: MarketplaceFetchStatus;
  wb: MarketplaceFetchStatus;
  ym: MarketplaceFetchStatus;
};

export type OrdersFetchResponse = {
  marketplaceStatus: Record<StoreId, StoreMarketplaceStatus>;
  groups: OrderGroup[];
};

export const BACKEND_ROOT = path.resolve(__dirname, '..');
export const STORAGE_DIR = process.env.STORAGE_DIR ?? path.join(BACKEND_ROOT, 'storage');
export const CONFIG_PATH = process.env.CONFIG_PATH ?? path.join(BACKEND_ROOT, 'config', 'settings.json');
/** @deprecated use storePaths('ivf').mapping */
export const MAPPING_PATH = path.join(STORAGE_DIR, 'stores', 'ivf', 'mapping.xlsx');
/** @deprecated legacy migration source */
export const LEGACY_MAPPING_PATH = path.join(STORAGE_DIR, 'mapping.xlsx');
export const WB_TITLES_CACHE_PATH = path.join(STORAGE_DIR, 'stores', 'ivf', 'wb-titles-cache.json');
export const OZON_PRODUCT_CACHE_PATH = path.join(STORAGE_DIR, 'stores', 'ivf', 'ozon-product-cache.json');
export const YM_PRODUCT_CACHE_PATH = path.join(STORAGE_DIR, 'stores', 'ivf', 'ym-product-cache.json');
export const REVIEWS_CACHE_PATH = path.join(STORAGE_DIR, 'reviews-cache.json');
export const OUTPUT_DIR = path.join(STORAGE_DIR, 'output');
export const OZON_OUTPUT_PATH = path.join(STORAGE_DIR, 'stores', 'ivf', 'output', 'ozon-stocks.xlsx');
export const WB_OUTPUT_PATH = path.join(STORAGE_DIR, 'stores', 'ivf', 'output', 'wb-stocks.xlsx');
