import fs from 'fs';
import path from 'path';
import {
  DEFAULT_TEXDESIGN_URL,
  GALTEX_THRESHOLD_KEYS,
} from '../constants';
import { STORES, type StoreId } from '../stores/registry';
import {
  removeRedundantTkMappingFile,
  sharedMappingExists,
} from '../stores/sharedMapping';
import { storePaths } from '../stores/storePaths';
import {
  migrateLegacyStorageLayout,
  migrateSettingsV1ToV2,
  readSettingsFileRaw,
  isSettingsV2,
  type SettingsFileV2,
  type StoreSettingsSlice,
} from './storageMigrationService';
import { CONFIG_PATH, STORAGE_DIR, ThresholdValue } from '../types';

const BACKEND_ROOT = path.resolve(__dirname, '..', '..');

const DEFAULT_THRESHOLDS: Record<string, ThresholdValue> = {
  galtex_gt_byaz_220_120: { threshold: 400, remain: 10 },
  galtex_gt_byaz_220_140: { threshold: 400, remain: 10 },
  galtex_gt_byaz_150_120: { threshold: 400, remain: 10 },
  galtex_gt_byaz_150_140: { threshold: 400, remain: 10 },
  galtex_gt_byaz_150_120_solid: { threshold: 400, remain: 10 },
  galtex_gt_byaz_150_140_solid: { threshold: 400, remain: 10 },
  galtex_gt_poplin_220: { threshold: 400, remain: 10 },
  td: { threshold: 600, remain: 5 },
  ad: { threshold: 600, remain: 5 },
  tdl: { threshold: 350, remain: 5 },
  logos: { threshold: 350, remain: 10 },
  tt: { threshold: 250, remain: 10 },
};

function defaultStoreSlice(): StoreSettingsSlice {
  return {
    thresholds: { ...DEFAULT_THRESHOLDS },
    mappingFile: null,
  };
}

function createDefaultSettingsV2(): SettingsFileV2 {
  return {
    version: 2,
    texdesignUrl: DEFAULT_TEXDESIGN_URL,
    texdesignEnabled: true,
    warehouseStockEnabled: false,
    stores: {
      ivf: defaultStoreSlice(),
      tk: defaultStoreSlice(),
    },
  };
}

function mergeThresholds(partial: Record<string, ThresholdValue> | undefined): Record<string, ThresholdValue> {
  return {
    ...DEFAULT_THRESHOLDS,
    ...partial,
  };
}

function normalizeSettings(raw: unknown): SettingsFileV2 {
  if (isSettingsV2(raw)) {
    return {
      ...createDefaultSettingsV2(),
      ...raw,
      stores: {
        ivf: {
          ...defaultStoreSlice(),
          ...raw.stores.ivf,
          thresholds: mergeThresholds(raw.stores.ivf?.thresholds),
        },
        tk: {
          ...defaultStoreSlice(),
          ...raw.stores.tk,
          thresholds: mergeThresholds(raw.stores.tk?.thresholds),
        },
      },
    };
  }

  const legacy = raw as Partial<SettingsFileV2 & { thresholds?: Record<string, ThresholdValue> }>;
  if (legacy && typeof legacy === 'object' && legacy.thresholds) {
    return migrateSettingsV1ToV2({
      texdesignUrl: legacy.texdesignUrl ?? DEFAULT_TEXDESIGN_URL,
      texdesignEnabled: legacy.texdesignEnabled ?? true,
      warehouseStockEnabled: legacy.warehouseStockEnabled ?? false,
      thresholds: mergeThresholds(legacy.thresholds),
      mappingFile: (legacy as { mappingFile?: StoreSettingsSlice['mappingFile'] }).mappingFile ?? null,
    });
  }

  return createDefaultSettingsV2();
}

function ensureDirs(): void {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  for (const store of STORES) {
    fs.mkdirSync(storePaths(store.id).outputDir, { recursive: true });
  }
}

function seedMappingFromRoot(storeId: StoreId): void {
  const mappingPath = storePaths(storeId).mapping;
  if (fs.existsSync(mappingPath)) return;

  const rootMapping = path.resolve(BACKEND_ROOT, '..', 'mapping.xlsx');
  if (!fs.existsSync(rootMapping)) return;

  fs.mkdirSync(path.dirname(mappingPath), { recursive: true });
  fs.copyFileSync(rootMapping, mappingPath);
}

export function initStorage(): void {
  ensureDirs();
  migrateLegacyStorageLayout();

  for (const store of STORES) {
    if (store.id === 'ivf') {
      seedMappingFromRoot('ivf');
    }
  }
  removeRedundantTkMappingFile();

  const raw = readSettingsFileRaw();
  if (!raw) {
    const settings = createDefaultSettingsV2();
    const ivfMapping = storePaths('ivf').mapping;
    if (fs.existsSync(ivfMapping)) {
      settings.stores.ivf.mappingFile = {
        storedFileName: 'mapping.xlsx',
        originalFileName: 'mapping.xlsx',
        uploadedAt: new Date().toISOString(),
      };
    }
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(settings, null, 2), 'utf-8');
    return;
  }

  if (!isSettingsV2(raw)) {
    const migrated = normalizeSettings(raw);
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(migrated, null, 2), 'utf-8');
  }
}

export function readSettings(): SettingsFileV2 {
  initStorage();
  const raw = readSettingsFileRaw();
  return normalizeSettings(raw ?? createDefaultSettingsV2());
}

export function writeSettings(settings: SettingsFileV2): void {
  ensureDirs();
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(settings, null, 2), 'utf-8');
}

export function readStoreSettings(storeId: StoreId): StoreSettingsSlice {
  return readSettings().stores[storeId];
}

export function updateTexdesignUrl(url: string): SettingsFileV2 {
  const settings = readSettings();
  settings.texdesignUrl = url;
  writeSettings(settings);
  return settings;
}

export function updateTexdesignEnabled(enabled: boolean): SettingsFileV2 {
  const settings = readSettings();
  settings.texdesignEnabled = enabled;
  writeSettings(settings);
  return settings;
}

export function updateWarehouseStockEnabled(enabled: boolean): SettingsFileV2 {
  const settings = readSettings();
  settings.warehouseStockEnabled = enabled;
  writeSettings(settings);
  return settings;
}

export function updateStoreThreshold(
  storeId: StoreId,
  key: string,
  value: ThresholdValue,
): SettingsFileV2 {
  const settings = readSettings();
  const slice = settings.stores[storeId];

  if (key === 'galtex') {
    for (const galtexKey of GALTEX_THRESHOLD_KEYS) {
      slice.thresholds[galtexKey] = { ...value };
    }
  } else {
    slice.thresholds[key] = { ...value };
  }

  writeSettings(settings);
  return settings;
}

export function updateStoreMappingMeta(storeId: StoreId, originalFileName: string): SettingsFileV2 {
  if (storeId === 'tk') {
    throw new Error('Mapping ТК не хранится отдельно');
  }
  const settings = readSettings();
  const meta = {
    storedFileName: 'mapping.xlsx',
    originalFileName,
    uploadedAt: new Date().toISOString(),
  };
  settings.stores.ivf.mappingFile = meta;
  settings.stores.tk.mappingFile = null;
  writeSettings(settings);
  removeRedundantTkMappingFile();
  return settings;
}

export function getOutputStatus(storeId: StoreId) {
  const paths = storePaths(storeId);
  const hasOzon = fs.existsSync(paths.ozonOutput);
  const hasWb = fs.existsSync(paths.wbOutput);

  let outputGeneratedAt: string | null = null;
  if (hasOzon) {
    outputGeneratedAt = fs.statSync(paths.ozonOutput).mtime.toISOString();
  } else if (hasWb) {
    outputGeneratedAt = fs.statSync(paths.wbOutput).mtime.toISOString();
  }

  return {
    hasOutput: { ozon: hasOzon, wb: hasWb },
    outputGeneratedAt,
  };
}

export type PublicStoreConfig = {
  thresholds: Record<string, ThresholdValue>;
  galtexThreshold: ThresholdValue;
  mappingFile: StoreSettingsSlice['mappingFile'];
  hasMapping: boolean;
  /** ТК: тот же файл, что IVF; префикс 2 на артикулах в рантайме */
  mappingSharedFromIvf?: boolean;
  hasOutput: { ozon: boolean; wb: boolean };
  outputGeneratedAt: string | null;
};

export function getPublicStoreConfig(storeId: StoreId): PublicStoreConfig {
  const settings = readSettings();
  const slice = settings.stores[storeId];
  const firstGaltex = slice.thresholds[GALTEX_THRESHOLD_KEYS[0]];
  const outputStatus = getOutputStatus(storeId);
  const ivfMappingFile = settings.stores.ivf.mappingFile;
  const usesSharedMapping = storeId === 'tk';
  const hasMapping = sharedMappingExists();

  return {
    thresholds: slice.thresholds,
    galtexThreshold: firstGaltex,
    mappingFile: usesSharedMapping ? ivfMappingFile : slice.mappingFile,
    hasMapping,
    mappingSharedFromIvf: usesSharedMapping,
    ...outputStatus,
  };
}

export type PublicAppConfig = {
  texdesignUrl: string;
  texdesignEnabled: boolean;
  warehouseStockEnabled: boolean;
  stores: Record<StoreId, PublicStoreConfig>;
};

export function getPublicAppConfig(): PublicAppConfig {
  const settings = readSettings();
  const stores = {} as Record<StoreId, PublicStoreConfig>;
  for (const store of STORES) {
    stores[store.id] = getPublicStoreConfig(store.id);
  }

  return {
    texdesignUrl: settings.texdesignUrl,
    texdesignEnabled: settings.texdesignEnabled,
    warehouseStockEnabled: settings.warehouseStockEnabled,
    stores,
  };
}

/** @deprecated use readSettings / readStoreSettings */
export function readConfig() {
  const settings = readSettings();
  const ivf = settings.stores.ivf;
  return {
    texdesignUrl: settings.texdesignUrl,
    texdesignEnabled: settings.texdesignEnabled,
    warehouseStockEnabled: settings.warehouseStockEnabled,
    thresholds: ivf.thresholds,
    mappingFile: ivf.mappingFile,
  };
}

/** @deprecated use getPublicAppConfig */
export function getPublicConfig(_legacy?: unknown) {
  const app = getPublicAppConfig();
  const ivf = app.stores.ivf;
  return {
    texdesignUrl: app.texdesignUrl,
    texdesignEnabled: app.texdesignEnabled,
    warehouseStockEnabled: app.warehouseStockEnabled,
    thresholds: ivf.thresholds,
    galtexThreshold: ivf.galtexThreshold,
    mappingFile: ivf.mappingFile,
    hasMapping: ivf.hasMapping,
    hasOutput: ivf.hasOutput,
    outputGeneratedAt: ivf.outputGeneratedAt,
    stores: app.stores,
  };
}
