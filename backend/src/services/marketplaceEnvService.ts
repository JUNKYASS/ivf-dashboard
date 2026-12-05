import fs from 'fs';
import path from 'path';
import { resolveEnvFilePath } from '../envFilePath';
import { STORES, type StoreId } from '../stores/registry';

type MarketplaceEnvKey =
  | 'OZON_CLIENT_ID'
  | 'OZON_API_KEY'
  | 'WB_API_TOKEN'
  | 'YM_API_TOKEN'
  | 'MPSTATS_TOKEN'
  | 'TK_OZON_CLIENT_ID'
  | 'TK_OZON_API_KEY'
  | 'TK_WB_API_TOKEN'
  | 'TK_YM_API_TOKEN';

const IVF_ENV_MAP = {
  ozonClientId: 'OZON_CLIENT_ID',
  ozonApiKey: 'OZON_API_KEY',
  wbApiToken: 'WB_API_TOKEN',
  ymApiToken: 'YM_API_TOKEN',
  mpstatsToken: 'MPSTATS_TOKEN',
} as const;

const TK_ENV_MAP = {
  ozonClientId: 'TK_OZON_CLIENT_ID',
  ozonApiKey: 'TK_OZON_API_KEY',
  wbApiToken: 'TK_WB_API_TOKEN',
  ymApiToken: 'TK_YM_API_TOKEN',
  mpstatsToken: 'MPSTATS_TOKEN',
} as const;

function envMapForStore(storeId: StoreId) {
  return storeId === 'tk' ? TK_ENV_MAP : IVF_ENV_MAP;
}

function getEnvPath(): string {
  return resolveEnvFilePath();
}

function maskSecret(value: string | undefined): string | null {
  if (!value) return null;
  if (value.length <= 4) return '****';
  return `****${value.slice(-4)}`;
}

export type MarketplaceApiPublicSlice = {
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
};

export type MarketplaceApiCredentials = {
  ozonClientId: string;
  ozonApiKey: string;
  wbApiToken: string;
  ymApiToken: string;
  mpstatsToken: string;
};

function readEnvKey(key: MarketplaceEnvKey): string {
  return process.env[key] ?? '';
}

export function getStoreMarketplaceApiPublicConfig(storeId: StoreId): MarketplaceApiPublicSlice {
  const map = envMapForStore(storeId);
  const clientId = readEnvKey(map.ozonClientId);
  const apiKey = readEnvKey(map.ozonApiKey);
  const wbToken = readEnvKey(map.wbApiToken);
  const ymToken = readEnvKey(map.ymApiToken);
  const mpstats = readEnvKey(map.mpstatsToken);

  return {
    ozon: {
      clientIdConfigured: Boolean(clientId),
      clientIdMask: maskSecret(clientId),
      apiKeyConfigured: Boolean(apiKey),
      apiKeyMask: maskSecret(apiKey),
    },
    wb: {
      apiTokenConfigured: Boolean(wbToken),
      apiTokenMask: maskSecret(wbToken),
    },
    ym: {
      apiTokenConfigured: Boolean(ymToken),
      apiTokenMask: maskSecret(ymToken),
    },
    mpstats: {
      apiTokenConfigured: Boolean(mpstats),
      apiTokenMask: maskSecret(mpstats),
      editable: storeId === 'ivf',
    },
  };
}

export function getMarketplaceApiPublicConfigByStore(): Record<StoreId, MarketplaceApiPublicSlice> {
  const result = {} as Record<StoreId, MarketplaceApiPublicSlice>;
  for (const store of STORES) {
    result[store.id] = getStoreMarketplaceApiPublicConfig(store.id);
  }
  return result;
}

export function getStoreCredentials(storeId: StoreId): MarketplaceApiCredentials {
  const map = envMapForStore(storeId);
  return {
    ozonClientId: readEnvKey(map.ozonClientId),
    ozonApiKey: readEnvKey(map.ozonApiKey),
    wbApiToken: readEnvKey(map.wbApiToken),
    ymApiToken: readEnvKey(map.ymApiToken),
    mpstatsToken: readEnvKey(map.mpstatsToken),
  };
}

/** @deprecated */
export function getMarketplaceApiCredentials(): MarketplaceApiCredentials {
  return getStoreCredentials('ivf');
}

/** @deprecated */
export function getMarketplaceApiPublicConfig(): MarketplaceApiPublicSlice {
  return getStoreMarketplaceApiPublicConfig('ivf');
}

export function updateStoreMarketplaceApiConfig(
  storeId: StoreId,
  updates: {
    ozonClientId?: string;
    ozonApiKey?: string;
    wbApiToken?: string;
    ymApiToken?: string;
    mpstatsToken?: string;
  },
): MarketplaceApiPublicSlice {
  if (storeId === 'tk' && updates.mpstatsToken?.trim()) {
    throw new Error('MPSTATS настраивается только для кабинета IVANOVOFABRIC');
  }

  const map = envMapForStore(storeId);
  const envUpdates: Partial<Record<MarketplaceEnvKey, string>> = {};

  if (updates.ozonClientId?.trim()) {
    envUpdates[map.ozonClientId] = updates.ozonClientId.trim();
  }
  if (updates.ozonApiKey?.trim()) {
    envUpdates[map.ozonApiKey] = updates.ozonApiKey.trim();
  }
  if (updates.wbApiToken?.trim()) {
    envUpdates[map.wbApiToken] = updates.wbApiToken.trim();
  }
  if (updates.ymApiToken?.trim()) {
    envUpdates[map.ymApiToken] = updates.ymApiToken.trim();
  }
  if (storeId === 'ivf' && updates.mpstatsToken?.trim()) {
    envUpdates.MPSTATS_TOKEN = updates.mpstatsToken.trim();
  }

  if (Object.keys(envUpdates).length > 0) {
    writeEnvUpdates(envUpdates);
  }

  return getStoreMarketplaceApiPublicConfig(storeId);
}

/** @deprecated */
export function updateMarketplaceApiConfig(updates: {
  ozonClientId?: string;
  ozonApiKey?: string;
  wbApiToken?: string;
  ymApiToken?: string;
  mpstatsToken?: string;
}): MarketplaceApiPublicSlice {
  return updateStoreMarketplaceApiConfig('ivf', updates);
}

function writeEnvUpdates(updates: Partial<Record<MarketplaceEnvKey, string>>): void {
  const envPath = getEnvPath();
  let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8') : '';

  for (const [key, value] of Object.entries(updates) as [MarketplaceEnvKey, string][]) {
    const regex = new RegExp(`^${key}=.*$`, 'm');
    const newLine = `${key}=${value}`;

    if (regex.test(content)) {
      content = content.replace(regex, newLine);
    } else {
      if (content.length > 0 && !content.endsWith('\n')) {
        content += '\n';
      }
      content += `${newLine}\n`;
    }

    process.env[key] = value;
  }

  fs.mkdirSync(path.dirname(envPath), { recursive: true });
  fs.writeFileSync(envPath, content, 'utf-8');
}
