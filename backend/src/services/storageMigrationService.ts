import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';
import { MAPPING_SHEETS } from '../constants';
import { STORES, type StoreId } from '../stores/registry';
import { storePaths } from '../stores/storePaths';
import { CONFIG_PATH, LEGACY_MAPPING_PATH, OUTPUT_DIR, STORAGE_DIR } from '../types';
import type { AppConfig, MappingFileInfo } from '../types';

const LEGACY_PRINTED_LABELS = path.join(STORAGE_DIR, 'printed-labels.json');
const LEGACY_CACHES: Array<{ legacy: string; name: keyof ReturnType<typeof storePaths> }> = [
  { legacy: path.join(STORAGE_DIR, 'wb-titles-cache.json'), name: 'wbTitlesCache' },
  { legacy: path.join(STORAGE_DIR, 'ozon-product-cache.json'), name: 'ozonProductCache' },
  { legacy: path.join(STORAGE_DIR, 'ym-product-cache.json'), name: 'ymProductCache' },
];

const LEGACY_OZON_OUTPUT = path.join(STORAGE_DIR, 'output', 'ozon-stocks.xlsx');
const LEGACY_WB_OUTPUT = path.join(STORAGE_DIR, 'output', 'wb-stocks.xlsx');

function isBusyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'EBUSY'
  );
}

function tryUnlink(filePath: string): void {
  try {
    fs.unlinkSync(filePath);
  } catch (error) {
    if (!isBusyError(error)) throw error;
  }
}

/** Перенос legacy → store; при EBUSY (файл открыт в Excel) — copy, источник не трогаем. */
function relocateIfExists(from: string, to: string): void {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });

  if (fs.existsSync(to)) {
    if (path.resolve(from) !== path.resolve(to)) {
      tryUnlink(from);
    }
    return;
  }

  try {
    fs.renameSync(from, to);
  } catch (error) {
    if (!isBusyError(error)) throw error;
    fs.copyFileSync(from, to);
  }
}

function copyIfMissing(from: string, to: string): void {
  if (!fs.existsSync(from) || fs.existsSync(to)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

/** IVF mapping: legacy часто новее/полнее после неудачного rename. */
export function ensureIvfMappingFromLegacy(): void {
  const ivfPath = storePaths('ivf').mapping;
  if (!fs.existsSync(LEGACY_MAPPING_PATH)) return;

  if (!fs.existsSync(ivfPath)) {
    fs.mkdirSync(path.dirname(ivfPath), { recursive: true });
    fs.copyFileSync(LEGACY_MAPPING_PATH, ivfPath);
    return;
  }

  const legacyStat = fs.statSync(LEGACY_MAPPING_PATH);
  const ivfStat = fs.statSync(ivfPath);
  if (legacyStat.size > ivfStat.size || legacyStat.mtimeMs > ivfStat.mtimeMs) {
    fs.copyFileSync(LEGACY_MAPPING_PATH, ivfPath);
  }
}

export function migrateLegacyStorageLayout(): void {
  const ivf = storePaths('ivf');

  relocateIfExists(LEGACY_MAPPING_PATH, ivf.mapping);
  ensureIvfMappingFromLegacy();
  relocateIfExists(LEGACY_OZON_OUTPUT, ivf.ozonOutput);
  relocateIfExists(LEGACY_WB_OUTPUT, ivf.wbOutput);
  relocateIfExists(LEGACY_PRINTED_LABELS, ivf.printedLabels);

  for (const { legacy, name } of LEGACY_CACHES) {
    relocateIfExists(legacy, storePaths('ivf')[name]);
  }

  if (fs.existsSync(OUTPUT_DIR)) {
    try {
      const entries = fs.readdirSync(OUTPUT_DIR);
      if (entries.length === 0) {
        fs.rmdirSync(OUTPUT_DIR);
      }
    } catch {
      // ignore
    }
  }

  for (const store of STORES) {
    fs.mkdirSync(storePaths(store.id).outputDir, { recursive: true });
  }

  seedTkMappingFromIvf();
}

export function seedTkMappingFromIvf(): void {
  const ivfMapping = storePaths('ivf').mapping;
  const tkMapping = storePaths('tk').mapping;
  if (!fs.existsSync(ivfMapping) || fs.existsSync(tkMapping)) return;

  const workbook = XLSX.readFile(ivfMapping);
  for (const sheetDef of MAPPING_SHEETS) {
    const sheet = workbook.Sheets[sheetDef.name];
    if (!sheet) continue;

    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as unknown[][];
    for (const row of rows) {
      const cell = row[0];
      if (cell === null || cell === undefined) continue;
      const raw = String(cell).trim();
      if (!raw) continue;
      if (raw.startsWith('2')) continue;
      row[0] = `2${raw}`;
    }

    const nextSheet = XLSX.utils.aoa_to_sheet(rows);
    workbook.Sheets[sheetDef.name] = nextSheet;
  }

  fs.mkdirSync(path.dirname(tkMapping), { recursive: true });
  XLSX.writeFile(workbook, tkMapping);
}

export type SettingsFileV2 = {
  version: 2;
  texdesignUrl: string;
  texdesignEnabled: boolean;
  warehouseStockEnabled: boolean;
  stores: Record<StoreId, StoreSettingsSlice>;
};

export type StoreSettingsSlice = {
  thresholds: AppConfig['thresholds'];
  mappingFile: MappingFileInfo;
};

export function migrateSettingsV1ToV2(legacy: AppConfig): SettingsFileV2 {
  const ivfPaths = storePaths('ivf');
  const mappingFile =
    legacy.mappingFile ??
    (fs.existsSync(ivfPaths.mapping)
      ? {
          storedFileName: 'mapping.xlsx',
          originalFileName: 'mapping.xlsx',
          uploadedAt: new Date().toISOString(),
        }
      : null);

  const defaultSlice: StoreSettingsSlice = {
    thresholds: { ...legacy.thresholds },
    mappingFile: null,
  };

  return {
    version: 2,
    texdesignUrl: legacy.texdesignUrl,
    texdesignEnabled: legacy.texdesignEnabled,
    warehouseStockEnabled: legacy.warehouseStockEnabled ?? false,
    stores: {
      ivf: {
        thresholds: { ...legacy.thresholds },
        mappingFile,
      },
      tk: {
        ...defaultSlice,
        mappingFile: fs.existsSync(storePaths('tk').mapping)
          ? {
              storedFileName: 'mapping.xlsx',
              originalFileName: 'mapping.xlsx (из IVF + префикс 2)',
              uploadedAt: new Date().toISOString(),
            }
          : null,
      },
    },
  };
}

export function readSettingsFileRaw(): unknown {
  if (!fs.existsSync(CONFIG_PATH)) return null;
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')) as unknown;
}

export function isSettingsV2(raw: unknown): raw is SettingsFileV2 {
  return (
    typeof raw === 'object' &&
    raw !== null &&
    (raw as SettingsFileV2).version === 2 &&
    typeof (raw as SettingsFileV2).stores === 'object'
  );
}
