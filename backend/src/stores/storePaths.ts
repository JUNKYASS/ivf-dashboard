import path from 'path';
import { STORAGE_DIR } from '../types';
import type { StoreId } from './registry';

export type StorePaths = {
  root: string;
  mapping: string;
  outputDir: string;
  ozonOutput: string;
  wbOutput: string;
  printedLabels: string;
  wbTitlesCache: string;
  ozonProductCache: string;
  ymProductCache: string;
};

export function storePaths(storeId: StoreId): StorePaths {
  const root = path.join(STORAGE_DIR, 'stores', storeId);
  const outputDir = path.join(root, 'output');
  return {
    root,
    mapping: path.join(root, 'mapping.xlsx'),
    outputDir,
    ozonOutput: path.join(outputDir, 'ozon-stocks.xlsx'),
    wbOutput: path.join(outputDir, 'wb-stocks.xlsx'),
    printedLabels: path.join(root, 'printed-labels.json'),
    wbTitlesCache: path.join(root, 'wb-titles-cache.json'),
    ozonProductCache: path.join(root, 'ozon-product-cache.json'),
    ymProductCache: path.join(root, 'ym-product-cache.json'),
  };
}
