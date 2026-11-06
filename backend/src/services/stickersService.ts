import { PDFDocument } from 'pdf-lib';
import { getStoreDefinition, STORES, type StoreId } from '../stores/registry';
import { getStoreCredentials } from './marketplaceEnvService';
import { generateOzonStickers } from './ozonLabelsService';
import { markPrinted } from './printedLabelsService';
import { StickersError, type StickersScope } from './stickersShared';
import { generateWbStickers } from './wbLabelsService';
import { generateYmStickers } from './ymLabelsService';

export { StickersError } from './stickersShared';

export type StickersMarketplace = 'ozon' | 'wb' | 'ym';
export type StickersStoreTarget = StoreId | 'all';

export type StickersGenerateResult = {
  pdfBytes: Uint8Array;
  count: number;
  skipped: string[];
};

export type StickersGenerateOptions = {
  scope?: StickersScope;
  storeId?: StickersStoreTarget;
};

async function mergePdfDocuments(parts: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const part of parts) {
    if (part.length === 0) continue;
    const source = await PDFDocument.load(part);
    const pages = await merged.copyPages(source, source.getPageIndices());
    for (const page of pages) {
      merged.addPage(page);
    }
  }
  return merged.save();
}

async function generateStickersForStore(
  marketplace: StickersMarketplace,
  storeId: StoreId,
  scope: StickersScope,
): Promise<StickersGenerateResult> {
  const credentials = getStoreCredentials(storeId);

  if (marketplace === 'ozon') {
    if (!credentials.ozonClientId || !credentials.ozonApiKey) {
      throw new StickersError(
        `Не настроены Ozon API ключи (${getStoreDefinition(storeId).shortLabel})`,
      );
    }
    const result = await generateOzonStickers(
      credentials.ozonClientId,
      credentials.ozonApiKey,
      storeId,
      scope,
    );
    markPrinted(storeId, 'ozon', result.printedIds);
    return {
      pdfBytes: result.pdfBytes,
      count: result.count,
      skipped: result.skipped,
    };
  }

  if (marketplace === 'wb') {
    if (!credentials.wbApiToken) {
      throw new StickersError(
        `Не настроен WB API token (${getStoreDefinition(storeId).shortLabel})`,
      );
    }
    const result = await generateWbStickers(credentials.wbApiToken, storeId, scope);
    markPrinted(storeId, 'wb', result.printedIds);
    return {
      pdfBytes: result.pdfBytes,
      count: result.count,
      skipped: result.skipped,
    };
  }

  if (!credentials.ymApiToken) {
    throw new StickersError(
      `Не настроен YM API token (${getStoreDefinition(storeId).shortLabel})`,
    );
  }
  const result = await generateYmStickers(credentials.ymApiToken, storeId, scope);
  markPrinted(storeId, 'ym', result.printedIds);
  return {
    pdfBytes: result.pdfBytes,
    count: result.count,
    skipped: result.skipped,
  };
}

function storeHasMarketplaceCredentials(storeId: StoreId, marketplace: StickersMarketplace): boolean {
  const credentials = getStoreCredentials(storeId);
  if (marketplace === 'ozon') {
    return Boolean(credentials.ozonClientId && credentials.ozonApiKey);
  }
  if (marketplace === 'wb') {
    return Boolean(credentials.wbApiToken);
  }
  return Boolean(credentials.ymApiToken);
}

export async function generateStickers(
  marketplace: StickersMarketplace,
  options: StickersGenerateOptions = {},
): Promise<StickersGenerateResult> {
  const scope = options.scope ?? 'all';
  const target = options.storeId ?? 'ivf';

  if (target !== 'all') {
    return generateStickersForStore(marketplace, target, scope);
  }

  const parts: Uint8Array[] = [];
  let count = 0;
  const skipped: string[] = [];
  let generatedAny = false;

  for (const store of STORES) {
    if (!storeHasMarketplaceCredentials(store.id, marketplace)) continue;
    try {
      const result = await generateStickersForStore(marketplace, store.id, scope);
      if (result.count > 0) {
        parts.push(result.pdfBytes);
        count += result.count;
        skipped.push(...result.skipped);
        generatedAny = true;
      }
    } catch (error) {
      if (error instanceof StickersError && generatedAny) {
        skipped.push(`${store.shortLabel}: ${error.message}`);
        continue;
      }
      throw error;
    }
  }

  if (!generatedAny || parts.length === 0) {
    throw new StickersError('Нет этикеток ни для одного кабинета');
  }

  return {
    pdfBytes: parts.length === 1 ? parts[0]! : await mergePdfDocuments(parts),
    count,
    skipped,
  };
}
