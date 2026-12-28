export type ThresholdValue = {
  threshold: number;
  remain: number;
};

export type MappingFileInfo = {
  storedFileName: string;
  originalFileName: string;
  uploadedAt: string;
} | null;

export type StoreId = 'ivf' | 'tk';

export type PublicStoreConfig = {
  thresholds: Record<string, ThresholdValue>;
  galtexThreshold: ThresholdValue;
  mappingFile: MappingFileInfo;
  hasMapping: boolean;
  mappingSharedFromIvf?: boolean;
  hasOutput: {
    ozon: boolean;
    wb: boolean;
  };
  outputGeneratedAt: string | null;
};

export type AppConfig = {
  texdesignUrl: string;
  texdesignEnabled: boolean;
  warehouseStockEnabled: boolean;
  stores: Record<StoreId, PublicStoreConfig>;
};

export type SupplierStatus = 'pending' | 'skipped' | 'processing' | 'success' | 'error';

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

export const GALTEX_MATERIALS = [
  { key: 'galtex_byaz_220_120', label: 'Бязь 220см/120гр наб.' },
  { key: 'galtex_byaz_220_140', label: 'Бязь 220см/140гр наб.' },
  { key: 'galtex_byaz_150_120', label: 'Бязь 150см/120гр наб.' },
  { key: 'galtex_byaz_150_140', label: 'Бязь 150см/140гр наб.' },
  { key: 'galtex_byaz_150_120_solid', label: 'Бязь 150см/120гр гл/кр' },
  { key: 'galtex_byaz_150_140_solid', label: 'Бязь 150см/140гр гл/кр' },
  { key: 'galtex_poplin_220', label: 'Поплин 220' },
] as const;

export const THRESHOLD_SUPPLIERS = [
  { key: 'galtex', label: 'Galtex' },
  { key: 'td', label: 'ТексДизайн' },
  { key: 'ad', label: 'АртДизайн' },
  { key: 'tdl', label: 'ТДЛ' },
  { key: 'logos', label: 'ЛогатексПРО' },
  { key: 'tt', label: 'Традиции Текстиля' },
] as const;

export const FILE_SUPPLIERS = [
  { id: 'ad', name: 'АртДизайн (ArtDesign)', fileKey: 'ad' },
  { id: 'tdl', name: 'ТДЛ (TDL)', fileKey: 'tdl' },
  { id: 'logos', name: 'ЛогатексПРО (Logos)', fileKey: 'logos' },
  { id: 'tt', name: 'Традиции Текстиля (TT)', fileKey: 'tt' },
] as const;

export type WbTitlesCacheStatus = {
  exists: boolean;
  updatedAt: string | null;
  count: number;
};

export type OzonProductCacheStatus = {
  exists: boolean;
  updatedAt: string | null;
  count: number;
};

export type YmProductCacheStatus = {
  exists: boolean;
  updatedAt: string | null;
  count: number;
};

export type ReviewsMarketplaceCacheStatus = {
  exists: boolean;
  updatedAt: string | null;
  reviewCount: number;
  productCount: number;
  source?: 'mpstats';
};

export type ReviewsCacheStatus = {
  wb: ReviewsMarketplaceCacheStatus;
  ozon: ReviewsMarketplaceCacheStatus;
};

export type ReviewGroupMemberRating = {
  article: string;
  resolvedKey: string;
  count: number;
  avgRating: number | null;
  isRequested: boolean;
};

export type ReviewRatingLookupResult = {
  marketplace: 'wb' | 'ozon';
  article: string;
  resolvedKey: string | null;
  count: number;
  avgRating: number | null;
  syncedAt: string | null;
  source: 'cache' | 'mpstats';
  groupMembers?: ReviewGroupMemberRating[];
  groupError?: string;
  stale?: boolean;
};

export type MarketplaceApiStoreSlice = {
  ozon: {
    clientIdConfigured: boolean;
    clientIdMask: string | null;
    apiKeyConfigured: boolean;
    apiKeyMask: string | null;
  };
  wb: {
    apiTokenConfigured: boolean;
    apiTokenMask: string | null;
  };
  ym: {
    apiTokenConfigured: boolean;
    apiTokenMask: string | null;
  };
  mpstats: {
    apiTokenConfigured: boolean;
    apiTokenMask: string | null;
    editable: boolean;
  };
  wbTitlesCache: WbTitlesCacheStatus;
  ozonProductCache: OzonProductCacheStatus;
  ymProductCache: YmProductCacheStatus;
};

export type MarketplaceApiPublicConfig = {
  stores: Record<StoreId, MarketplaceApiStoreSlice>;
  reviewsCache: ReviewsCacheStatus;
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

export type WarehouseStockUploadResponse = {
  file: WarehouseStockFileInfo;
  stockByArticle: Record<string, number>;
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

export type PriceControlStatus = 'low' | 'high' | 'no_limit' | 'ok' | 'raise';

export type PriceBoostSignal = 'raise' | 'hold';

export type PriceBoost = {
  actionId: number;
  actionTitle: string;
  currentBoost: number;
  minBoost: number;
  maxBoost: number;
  priceMinElastic: number | null;
  priceMaxElastic: number | null;
  signal: PriceBoostSignal | null;
};

export type PriceActionRef = {
  actionId: number;
  actionTitle: string;
};

export type ElasticCandidateFit = {
  actionId: number;
  actionTitle: string;
  priceMinElastic: number;
  fitsMinBoost: boolean;
};

export type PriceControlRow = {
  offerId: string;
  productId: number;
  sku: number | null;
  name: string | null;
  price: number;
  minPrice: number | null;
  deviationRub: number | null;
  deviationPercent: number | null;
  status: PriceControlStatus;
  inSale?: boolean;
  boost?: PriceBoost | null;
  actions?: PriceActionRef[];
  elasticFit?: ElasticCandidateFit | null;
};

export type PriceMedianWatchResponse = {
  offerIds: string[];
};

export type PriceControlResponse = {
  storeId: StoreId;
  marketplace: 'ozon' | 'wb' | 'ym';
  analyzedAt: string;
  upperRatio: number;
  totalInSale: number;
  counts: { low: number; high: number; noLimit: number; raise: number };
  rows: PriceControlRow[];
  medianWatchOfferIds?: string[];
  /** Всего SKU «в продаже» по API маркетплейса (в ЛК ЯМ/Ozon и т.д.). */
  inSaleOfferTotal?: number;
  inSaleStatus?: 'ok' | 'unavailable';
  inSaleError?: string | null;
  boostStatus?: 'ok' | 'unavailable';
  boostError?: string | null;
  boostFetchedAt?: string | null;
};

/** Минимальный срез строки для запроса буста (без всего кабинета). */
export type PriceControlBoostRequestRow = {
  offerId: string;
  productId: number;
  price: number;
  minPrice: number | null;
  status: PriceControlStatus;
};

export type PriceControlBoostPatch = Pick<
  PriceControlRow,
  'offerId' | 'boost' | 'actions' | 'elasticFit' | 'status'
>;

export type PriceControlBoostResponse = {
  patches: PriceControlBoostPatch[];
  boostStatus: 'ok' | 'unavailable';
  boostError: string | null;
  boostFetchedAt: string | null;
};

export type StockChannelId = `${StoreId}:ozon` | `${StoreId}:wb` | `${StoreId}:ym`;

export type StockSyncChannelMeta = {
  id: StockChannelId;
  label: string;
  storeId: StoreId;
  marketplace: 'ozon' | 'wb' | 'ym';
  configured: boolean;
  warehouseId: string | null;
  warehouseName: string | null;
  stale: boolean;
};

export type StockSyncItemChannel = {
  channelId: StockChannelId;
  enabled: boolean;
  cardStatus: 'ok' | 'missing';
  lastPushedQty: number | null;
  lastPushedAt: string | null;
  lastError: string | null;
};

export type StockSyncItem = {
  article: string;
  title: string | null;
  unit: string;
  onHand: number;
  buffer: number | null;
  effectiveBuffer: number;
  reserved: number;
  published: number | null;
  countedAt: string | null;
  oversell: boolean;
  channels: StockSyncItemChannel[];
};

export type StockSyncOverview = {
  settings: {
    autoEnabled: boolean;
    intervalMin: number;
    defaultBuffer: number;
    publishEnabled: boolean;
  };
  runtime: { running: boolean; lastStart: number; pending: boolean; scheduledInMs: number };
  channels: StockSyncChannelMeta[];
  lastRun: StockSyncRun | null;
  items: StockSyncItem[];
};

export type StockSyncRun = {
  id: number;
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  summary: unknown;
};

export type StockSyncMovement = {
  id: number;
  article: string;
  delta: number;
  onHandAfter: number;
  reason: string;
  ref: string | null;
  createdAt: string;
};

export type StockSyncJournal = {
  runs: StockSyncRun[];
  movements: StockSyncMovement[];
};

export type PricesMarketplace = 'ozon' | 'wb' | 'ym';

export type PricesTaxProfile = {
  usnRate: number;
  vatRate: number;
  minTaxRate: number;
  targetMargin: number;
};

export type PricesFamilyInputs = {
  price: number | null;
  cost: number | null;
  commissionRate: number | null;
  acquiringRate: number | null;
  dropoff: number | null;
  logistics: number | null;
  lastMile: number | null;
  reverse: number | null;
  penalty: number | null;
  laborCost: number | null;
};

export type PricesInputLocks = Partial<Record<keyof PricesFamilyInputs, boolean>>;

export type PricesFamilyPatch = Partial<PricesFamilyInputs> & {
  inputLocks?: Partial<Record<keyof PricesFamilyInputs, boolean>>;
};

export type PricesValueSpread = {
  min: number;
  max: number;
  avg: number;
  median: number;
};

export type PricesFeeSpreads = {
  commissionRate: PricesValueSpread | null;
  acquiringRate: PricesValueSpread | null;
  dropoff: PricesValueSpread | null;
  logistics: PricesValueSpread | null;
  lastMile: PricesValueSpread | null;
  reverse: PricesValueSpread | null;
  penalty: PricesValueSpread | null;
};

export type PricesFamilyAnalysis = {
  from: string;
  to: string;
  sales: number;
  returns: number;
  seller: number;
  avgSellerPrice: number | null;
  cardPriceMedian: number | null;
  reverseTotal?: number;
  penaltyTotal?: number;
  spreads: PricesFeeSpreads | null;
  analyzedAt: string;
};

export type PricesUnitResult = {
  commissionRub: number | null;
  acquiringRub: number | null;
  ozonTotal: number | null;
  payout: number | null;
  vatOut: number | null;
  vatInCost: number | null;
  vatInOzon: number | null;
  vatPayable: number | null;
  incomeExVat: number | null;
  profitBeforeUsn: number | null;
  usnOnProfit: number | null;
  minTax: number | null;
  usnPaid: number | null;
  net: number | null;
  margin: number | null;
  deviationFromTarget: number | null;
  priceForTarget: number | null;
  baseMargin: number | null;
  regime: string;
};

export type PricesFamilyView = {
  familyKey: string;
  displayName: string;
  inputs: PricesFamilyInputs;
  inputLocks: PricesInputLocks;
  analysis: PricesFamilyAnalysis | null;
  updatedAt: string;
  result: PricesUnitResult;
};

export type PricesSnapshot = {
  storeId: StoreId;
  marketplace: PricesMarketplace;
  tax: PricesTaxProfile;
  families: PricesFamilyView[];
  lastAnalysis: { from: string; to: string; sales: number; analyzedAt: string } | null;
};

export type StockSyncSettingsView = {
  autoEnabled: boolean;
  intervalMin: number;
  defaultBuffer: number;
  publishEnabled: boolean;
  webhookSecret: string;
  webhookUrls: { ozon: string; ym: string };
  channels: Array<{
    id: StockChannelId;
    label: string;
    storeId: StoreId;
    marketplace: 'ozon' | 'wb' | 'ym';
    configured: boolean;
    warehouseId: string | null;
    warehouseName: string | null;
    warehouses: Array<{ id: string; name: string }>;
    error: string | null;
  }>;
};
