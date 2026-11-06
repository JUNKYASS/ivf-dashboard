import { useState } from 'react';
import { api } from '../api/client';
import type { MarketplaceApiPublicConfig, MarketplaceApiStoreSlice, StoreId } from '../types';
import { CollapsibleSection } from './CollapsibleSection';
import { getStoreDefinition } from '../stores/registry';

type Props = {
  storeId: StoreId;
  config: MarketplaceApiStoreSlice | null;
  onConfigChange: (config: MarketplaceApiPublicConfig) => void;
};

export function MarketplaceApiBlock({ storeId, config, onConfigChange }: Props) {
  const [ozonClientId, setOzonClientId] = useState('');
  const [ozonApiKey, setOzonApiKey] = useState('');
  const [wbApiToken, setWbApiToken] = useState('');
  const [ymApiToken, setYmApiToken] = useState('');
  const [mpstatsToken, setMpstatsToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const mpstatsEditable = config?.mpstats.editable ?? storeId === 'ivf';

  const configuredCount = [
    config?.ozon.clientIdConfigured,
    config?.ozon.apiKeyConfigured,
    config?.wb.apiTokenConfigured,
    config?.ym.apiTokenConfigured,
    mpstatsEditable ? config?.mpstats.apiTokenConfigured : false,
  ].filter(Boolean).length;

  const handleSave = async () => {
    if (!ozonClientId && !ozonApiKey && !wbApiToken && !ymApiToken && !mpstatsToken) return;

    setSaving(true);
    setSaved(false);
    try {
      const data = await api.saveMarketplaceApiConfig(storeId, {
        ozonClientId: ozonClientId || undefined,
        ozonApiKey: ozonApiKey || undefined,
        wbApiToken: wbApiToken || undefined,
        ymApiToken: ymApiToken || undefined,
        mpstatsToken: mpstatsEditable ? mpstatsToken || undefined : undefined,
      });
      setOzonClientId('');
      setOzonApiKey('');
      setWbApiToken('');
      setYmApiToken('');
      setMpstatsToken('');
      setSaved(true);
      onConfigChange(data);
    } finally {
      setSaving(false);
    }
  };

  return (
    <CollapsibleSection title="API маркетплейсов" summary={`Ключи: ${configuredCount}/5`}>
      <div className="marketplace-api-grid">
        <div className="field">
          <label htmlFor={`ozon-client-id-${storeId}`}>Ozon Client-Id</label>
          <input
            id={`ozon-client-id-${storeId}`}
            className="clay-input"
            type="password"
            autoComplete="off"
            placeholder={
              config?.ozon.clientIdConfigured
                ? `Сохранён (${config.ozon.clientIdMask})`
                : 'Введите Client-Id'
            }
            value={ozonClientId}
            onChange={(e) => setOzonClientId(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`ozon-api-key-${storeId}`}>Ozon Api-Key</label>
          <input
            id={`ozon-api-key-${storeId}`}
            className="clay-input"
            type="password"
            autoComplete="off"
            placeholder={
              config?.ozon.apiKeyConfigured
                ? `Сохранён (${config.ozon.apiKeyMask})`
                : 'Введите Api-Key'
            }
            value={ozonApiKey}
            onChange={(e) => setOzonApiKey(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`wb-api-token-${storeId}`}>WB API Token</label>
          <input
            id={`wb-api-token-${storeId}`}
            className="clay-input"
            type="password"
            autoComplete="off"
            placeholder={
              config?.wb.apiTokenConfigured
                ? `Сохранён (${config.wb.apiTokenMask})`
                : 'Введите токен'
            }
            value={wbApiToken}
            onChange={(e) => setWbApiToken(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`ym-api-token-${storeId}`}>Яндекс Маркет API Token</label>
          <input
            id={`ym-api-token-${storeId}`}
            className="clay-input"
            type="password"
            autoComplete="off"
            placeholder={
              config?.ym.apiTokenConfigured
                ? `Сохранён (${config.ym.apiTokenMask})`
                : 'Введите Api-Key токен'
            }
            value={ymApiToken}
            onChange={(e) => setYmApiToken(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`mpstats-api-token-${storeId}`}>MPSTATS Token</label>
          <input
            id={`mpstats-api-token-${storeId}`}
            className="clay-input"
            type="password"
            autoComplete="off"
            disabled={!mpstatsEditable}
            placeholder={
              !mpstatsEditable
                ? 'Только для IVANOVOFABRIC'
                : config?.mpstats.apiTokenConfigured
                  ? `Сохранён (${config.mpstats.apiTokenMask})`
                  : 'Введите токен MPSTATS'
            }
            value={mpstatsToken}
            onChange={(e) => setMpstatsToken(e.target.value)}
          />
          {!mpstatsEditable && (
            <p className="section-hint">MPSTATS токен редактируется в кабинете IVANOVOFABRIC</p>
          )}
        </div>
      </div>

      <div className="marketplace-api-actions">
        <button
          type="button"
          className="clay-btn"
          disabled={
            saving || (!ozonClientId && !ozonApiKey && !wbApiToken && !ymApiToken && !mpstatsToken)
          }
          onClick={() => void handleSave()}
        >
          {saving ? 'Сохранение...' : `Сохранить ключи ${getStoreDefinition(storeId).shortLabel}`}
        </button>
        {saved && <span className="save-hint">Ключи сохранены в .env</span>}
      </div>
    </CollapsibleSection>
  );
}
