import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import { resolveEnvFilePath } from '../envFilePath';
import { getStoreMarketplaceApiPublicConfig, updateStoreMarketplaceApiConfig } from './marketplaceEnvService';

const savedEnvPath = process.env.ENV_FILE_PATH;
const touchedKeys: string[] = [];

afterEach(() => {
  if (savedEnvPath === undefined) {
    delete process.env.ENV_FILE_PATH;
  } else {
    process.env.ENV_FILE_PATH = savedEnvPath;
  }
  for (const key of touchedKeys.splice(0)) {
    delete process.env[key];
  }
});

function withTempEnvFile(initial: string, run: (envPath: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ivf-env-'));
  const envPath = path.join(dir, '.env');
  fs.writeFileSync(envPath, initial, 'utf-8');
  process.env.ENV_FILE_PATH = envPath;

  try {
    run(envPath);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('resolveEnvFilePath uses ENV_FILE_PATH when set', () => {
  const custom = path.join(os.tmpdir(), 'custom.env');
  process.env.ENV_FILE_PATH = custom;
  assert.equal(resolveEnvFilePath(), path.resolve(custom));
});

test('updateStoreMarketplaceApiConfig rewrites existing key in env file', () => {
  withTempEnvFile('YM_API_TOKEN=old-value\n', (envPath) => {
    touchedKeys.push('YM_API_TOKEN');
    const publicConfig = updateStoreMarketplaceApiConfig('ivf', {
      ymApiToken: 'new-yandex-token',
    });

    const content = fs.readFileSync(envPath, 'utf-8');
    assert.match(content, /^YM_API_TOKEN=new-yandex-token$/m);
    assert.equal(process.env.YM_API_TOKEN, 'new-yandex-token');
    assert.equal(publicConfig.ym.apiTokenConfigured, true);
    assert.equal(publicConfig.ym.apiTokenMask, '****oken');
  });
});

test('updateStoreMarketplaceApiConfig appends TK ozon keys to env file', () => {
  withTempEnvFile('', (envPath) => {
    touchedKeys.push('TK_OZON_CLIENT_ID', 'TK_OZON_API_KEY');
    updateStoreMarketplaceApiConfig('tk', {
      ozonClientId: 'tk-client-42',
      ozonApiKey: 'tk-secret-key',
    });

    const content = fs.readFileSync(envPath, 'utf-8');
    assert.match(content, /^TK_OZON_CLIENT_ID=tk-client-42$/m);
    assert.match(content, /^TK_OZON_API_KEY=tk-secret-key$/m);
    const tkPublic = getStoreMarketplaceApiPublicConfig('tk');
    assert.equal(tkPublic.ozon.clientIdConfigured, true);
    assert.equal(tkPublic.ozon.apiKeyConfigured, true);
  });
});