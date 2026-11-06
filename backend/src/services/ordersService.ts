import fs from 'fs';
import {
  BEDDING_ARTICLE_PREFIXES,
  ORDER_GROUP_KEYS,
  SUPPLIER_PREFIX_CONFIG,
  UNMAPPED_MARKETPLACE_PREFIXES,
} from '../constants';
import { toLogicalMarketplaceArticle } from '../stores/articleLogic';
import { getStoreDefinition, STORES, type StoreId } from '../stores/registry';
import { storePaths } from '../stores/storePaths';
import type {
  MarketplaceFetchStatus,
  OrderGroup,
  OrderRow,
  OrdersFetchResponse,
  RawOrderLine,
  StoreMarketplaceStatus,
} from '../types';
import {
  buildMappingIndex,
  getArticlePrefix,
  normalizeArticle,
} from './mappingLookupService';
import { getStoreCredentials } from './marketplaceEnvService';
import { lookupOzonProductImage } from './ozonProductCacheService';
import { fetchOzonOrders } from './ozonOrdersService';
import { fetchWbOrders } from './wbOrdersService';
import { fetchYmOrders } from './ymOrdersService';
import { buildWarehouseStockIndex } from './warehouseStockService';
import { classifyFabricSaleType } from './fabricSaleTypeService';

type AggregatedLine = {
  storeId: StoreId;
  marketplaceArticle: string;
  productTitle: string | null;
  imageUrl: string | null;
  quantity: number;
  postingNumbers: string[];
};

type ClassifiedLine = AggregatedLine & {
  groupKey: (typeof ORDER_GROUP_KEYS)[number];
  supplierArticle: string | null;
};

const GROUP_TITLES: Record<(typeof ORDER_GROUP_KEYS)[number], string> = {
  galtex: 'Galtex',
  texdesign: 'ТексДизайн',
  kumtex: 'КумТекс',
  artdesign: 'АртДизайн',
  tt: 'Традиции Текстиля',
  logatex: 'ЛогатексПРО',
  tdl: 'ТДЛ',
  chanshu: 'Чаншу',
  lakitex: 'ЛакиТекс',
  fenix: 'Феникс',
  bedding: 'Постельное белье',
  unmapped: 'Без сопоставления',
};

function emptyStoreStatus(message: string): StoreMarketplaceStatus {
  return {
    ozon: { status: 'error', message },
    wb: { status: 'error', message },
    ym: { status: 'error', message },
  };
}

function isBeddingArticle(article: string): boolean {
  const prefix = getArticlePrefix(article);
  return (BEDDING_ARTICLE_PREFIXES as readonly string[]).includes(prefix);
}

function isForcedUnmappedArticle(article: string): boolean {
  const prefix = getArticlePrefix(article);
  return (UNMAPPED_MARKETPLACE_PREFIXES as readonly string[]).includes(prefix);
}

function resolveGroupByMarketplacePrefix(
  marketplaceArticle: string,
): (typeof ORDER_GROUP_KEYS)[number] | null {
  const prefix = getArticlePrefix(marketplaceArticle);
  const supplier = SUPPLIER_PREFIX_CONFIG[prefix];
  return supplier ? (supplier.key as (typeof ORDER_GROUP_KEYS)[number]) : null;
}

function classifyArticle(
  storeId: StoreId,
  marketplaceArticle: string,
  mappingIndex: Map<string, { supplierArticle: string; sheetName: string }>,
): Pick<ClassifiedLine, 'groupKey' | 'supplierArticle'> {
  const logicalArticle = toLogicalMarketplaceArticle(marketplaceArticle, storeId);

  if (isBeddingArticle(logicalArticle)) {
    return { groupKey: 'bedding', supplierArticle: null };
  }

  if (isForcedUnmappedArticle(logicalArticle)) {
    return { groupKey: 'unmapped', supplierArticle: null };
  }

  const match = mappingIndex.get(normalizeArticle(marketplaceArticle));
  const supplierArticle = match?.supplierArticle ?? null;

  const groupKey = resolveGroupByMarketplacePrefix(logicalArticle);
  if (groupKey) {
    return { groupKey, supplierArticle };
  }

  return { groupKey: 'unmapped', supplierArticle };
}

function attachOzonImagesFromCache(lines: RawOrderLine[]): RawOrderLine[] {
  return lines.map((line) =>
    line.marketplace === 'ozon'
      ? {
          ...line,
          imageUrl: lookupOzonProductImage(line.marketplaceArticle, line.storeId),
        }
      : line,
  );
}

function aggregateRawLines(lines: RawOrderLine[]): AggregatedLine[] {
  const map = new Map<string, AggregatedLine>();

  for (const line of lines) {
    const key = `${line.storeId}:${normalizeArticle(line.marketplaceArticle)}`;
    const existing = map.get(key);

    if (existing) {
      existing.quantity += line.quantity;
      if (!existing.productTitle && line.productTitle) {
        existing.productTitle = line.productTitle;
      }
      if (!existing.imageUrl && line.imageUrl) {
        existing.imageUrl = line.imageUrl;
      }
      if (!existing.postingNumbers.includes(line.postingNumber)) {
        existing.postingNumbers.push(line.postingNumber);
      }
    } else {
      map.set(key, {
        storeId: line.storeId,
        marketplaceArticle: line.marketplaceArticle,
        productTitle: line.productTitle,
        imageUrl: line.imageUrl,
        quantity: line.quantity,
        postingNumbers: [line.postingNumber],
      });
    }
  }

  return Array.from(map.values());
}

function buildGroups(
  classifiedLines: ClassifiedLine[],
  warehouseIndex: Map<string, number>,
): OrderGroup[] {
  const grouped = new Map<(typeof ORDER_GROUP_KEYS)[number], OrderRow[]>();

  for (const line of classifiedLines) {
    const logicalArticle = toLogicalMarketplaceArticle(line.marketplaceArticle, line.storeId);
    const rows = grouped.get(line.groupKey) ?? [];
    rows.push({
      storeId: line.storeId,
      marketplaceArticle: line.marketplaceArticle,
      productTitle: line.productTitle,
      imageUrl: line.imageUrl,
      supplierArticle: line.supplierArticle,
      quantity: line.quantity,
      warehouseStock: warehouseIndex.get(normalizeArticle(logicalArticle)) ?? 0,
      fabricSaleType: classifyFabricSaleType(logicalArticle),
      postingNumbers: line.postingNumbers,
    });
    grouped.set(line.groupKey, rows);
  }

  return ORDER_GROUP_KEYS.filter((key) => grouped.has(key)).map((key) => {
    const rows = grouped.get(key)!;
    const totalQuantity = rows.reduce((sum, row) => sum + row.quantity, 0);

    return {
      key,
      title: GROUP_TITLES[key],
      positionCount: rows.length,
      totalQuantity,
      rows,
      copyMarketplaceArticles: key === 'bedding' || key === 'unmapped',
    };
  });
}

async function fetchMarketplaceLines(
  fetcher: () => Promise<RawOrderLine[]>,
): Promise<{ lines: RawOrderLine[]; status: MarketplaceFetchStatus }> {
  try {
    const lines = await fetcher();
    return {
      lines,
      status: {
        status: 'success',
        positionCount: lines.length,
        message: `получено ${lines.length} поз.`,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Неизвестная ошибка';
    return {
      lines: [],
      status: { status: 'error', message },
    };
  }
}

function tagLines(
  storeId: StoreId,
  lines: import('../types').MarketplaceOrderLine[],
): RawOrderLine[] {
  return lines.map((line) => ({ ...line, storeId }));
}

async function fetchStoreOrders(storeId: StoreId): Promise<{
  lines: RawOrderLine[];
  status: StoreMarketplaceStatus;
}> {
  const mappingPath = storePaths(storeId).mapping;
  if (!fs.existsSync(mappingPath)) {
    const message = `Mapping не загружен (${getStoreDefinition(storeId).shortLabel})`;
    return { lines: [], status: emptyStoreStatus(message) };
  }

  const credentials = getStoreCredentials(storeId);

  const ozonPromise =
    credentials.ozonClientId && credentials.ozonApiKey
      ? fetchMarketplaceLines(async () =>
          tagLines(
            storeId,
            await fetchOzonOrders(credentials.ozonClientId, credentials.ozonApiKey),
          ),
        )
      : Promise.resolve({
          lines: [] as RawOrderLine[],
          status: {
            status: 'error' as const,
            message: 'Не настроены Ozon API ключи',
          },
        });

  const wbPromise = credentials.wbApiToken
    ? fetchMarketplaceLines(async () =>
        tagLines(storeId, await fetchWbOrders(credentials.wbApiToken)),
      )
    : Promise.resolve({
        lines: [] as RawOrderLine[],
        status: {
          status: 'error' as const,
          message: 'Не настроен WB API token',
        },
      });

  const ymPromise = credentials.ymApiToken
    ? fetchMarketplaceLines(async () =>
        tagLines(storeId, await fetchYmOrders(credentials.ymApiToken)),
      )
    : Promise.resolve({
        lines: [] as RawOrderLine[],
        status: {
          status: 'error' as const,
          message: 'Не настроен YM API token',
        },
      });

  const [ozonResult, wbResult, ymResult] = await Promise.all([
    ozonPromise,
    wbPromise,
    ymPromise,
  ]);

  return {
    lines: [
      ...attachOzonImagesFromCache(ozonResult.lines),
      ...wbResult.lines,
      ...ymResult.lines,
    ],
    status: {
      ozon: ozonResult.status,
      wb: wbResult.status,
      ym: ymResult.status,
    },
  };
}

export async function fetchAndProcessOrders(): Promise<OrdersFetchResponse> {
  const hasAnyMapping = STORES.some((store) => fs.existsSync(storePaths(store.id).mapping));
  if (!hasAnyMapping) {
    throw new Error('Mapping-файлы не загружены, сопоставление артикулов невозможно');
  }

  const warehouseIndex = buildWarehouseStockIndex();
  const marketplaceStatus = {} as Record<StoreId, StoreMarketplaceStatus>;
  const allRawLines: RawOrderLine[] = [];

  for (const store of STORES) {
    const result = await fetchStoreOrders(store.id);
    marketplaceStatus[store.id] = result.status;
    allRawLines.push(...result.lines);
  }

  const mappingByStore = new Map<StoreId, ReturnType<typeof buildMappingIndex>>();
  for (const store of STORES) {
    if (fs.existsSync(storePaths(store.id).mapping)) {
      mappingByStore.set(store.id, buildMappingIndex(store.id));
    }
  }

  const aggregated = aggregateRawLines(allRawLines);

  const classified: ClassifiedLine[] = aggregated.map((line) => {
    const mappingIndex = mappingByStore.get(line.storeId) ?? new Map();
    return {
      ...line,
      ...classifyArticle(line.storeId, line.marketplaceArticle, mappingIndex),
    };
  });

  return {
    marketplaceStatus,
    groups: buildGroups(classified, warehouseIndex),
  };
}
