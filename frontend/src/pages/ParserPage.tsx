import { api } from '../api/client';
import { GaltexCard } from '../components/GaltexCard';
import { SupplierCard } from '../components/SupplierCard';
import { TexdesignCard } from '../components/TexdesignCard';
import { STORES } from '../stores/registry';
import type { AppConfig, GenerateResponse, StoreId, SupplierResult } from '../types';
import { FILE_SUPPLIERS, GALTEX_MATERIALS } from '../types';
import { useCallback, useEffect, useState } from 'react';

export function ParserPage() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [texdesignUrl, setTexdesignUrl] = useState('');
  const [texdesignEnabled, setTexdesignEnabled] = useState(true);
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [generatingStore, setGeneratingStore] = useState<StoreId | null>(null);
  const [results, setResults] = useState<Record<string, SupplierResult>>({});
  const [downloadPanelShimmer, setDownloadPanelShimmer] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const triggerDownloadPanelShimmer = useCallback(() => {
    setDownloadPanelShimmer(false);
    requestAnimationFrame(() => setDownloadPanelShimmer(true));
  }, []);

  const loadConfig = useCallback(async () => {
    const data = await api.getConfig();
    setConfig(data);
    setTexdesignUrl(data.texdesignUrl);
    setTexdesignEnabled(data.texdesignEnabled);
  }, []);

  useEffect(() => {
    void loadConfig().catch((err: Error) => setError(err.message));
  }, [loadConfig]);

  const handleTexdesignUrlBlur = async () => {
    if (!config || texdesignUrl === config.texdesignUrl) return;
    const data = await api.saveTexdesignUrl(texdesignUrl);
    setConfig(data);
  };

  const handleTexdesignEnabledChange = async (enabled: boolean) => {
    setTexdesignEnabled(enabled);
    if (!config || enabled === config.texdesignEnabled) return;
    try {
      const data = await api.saveTexdesignEnabled(enabled);
      setConfig(data);
    } catch (err) {
      setTexdesignEnabled(config.texdesignEnabled);
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    }
  };

  const handleFileChange = (key: string, file: File | null) => {
    setFiles((prev) => ({ ...prev, [key]: file }));
    setResults((prev) => {
      const next = { ...prev };
      delete next[key === 'galtex' ? 'galtex' : key];
      return next;
    });
  };

  const handleGenerate = async (storeId: StoreId) => {
    setGeneratingStore(storeId);
    setError(null);
    setResults({});

    const processingState: Record<string, SupplierResult> = {};
    if (GALTEX_MATERIALS.some((m) => files[m.key])) {
      processingState.galtex = { status: 'processing' };
    }
    if (texdesignEnabled && texdesignUrl.trim()) {
      processingState.td = { status: 'processing' };
    }
    for (const supplier of FILE_SUPPLIERS) {
      if (files[supplier.fileKey]) {
        processingState[supplier.id] = { status: 'processing' };
      }
    }
    setResults(processingState);

    try {
      const formData = new FormData();
      for (const material of GALTEX_MATERIALS) {
        const file = files[material.key];
        if (file) formData.append(material.key, file);
      }
      for (const supplier of FILE_SUPPLIERS) {
        const file = files[supplier.fileKey];
        if (file) formData.append(supplier.fileKey, file);
      }

      const response: GenerateResponse = await api.generate(storeId, formData);
      setResults(response.suppliers);

      setConfig((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          stores: {
            ...prev.stores,
            [storeId]: {
              ...prev.stores[storeId],
              hasOutput: response.hasOutput,
              outputGeneratedAt: response.outputGeneratedAt,
            },
          },
        };
      });

      await loadConfig();

      if (response.hasOutput.ozon || response.hasOutput.wb) {
        triggerDownloadPanelShimmer();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка генерации');
    } finally {
      setGeneratingStore(null);
    }
  };

  if (!config) {
    return (
      <div>
        <h1 className="page-title">Парсер остатков</h1>
        {error ? <p className="text-error">{error}</p> : <div className="spinner" />}
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Парсер остатков</h1>

      <GaltexCard
        files={files}
        result={results.galtex}
        generating={generatingStore !== null}
        onFileChange={handleFileChange}
      />

      <div className="suppliers-grid">
        {FILE_SUPPLIERS.map((supplier) => (
          <SupplierCard
            key={supplier.id}
            name={supplier.name}
            fileKey={supplier.fileKey}
            file={files[supplier.fileKey] ?? null}
            result={results[supplier.id]}
            generating={generatingStore !== null}
            onFileChange={handleFileChange}
          />
        ))}

        <TexdesignCard
          url={texdesignUrl}
          enabled={texdesignEnabled}
          result={results.td}
          generating={generatingStore !== null}
          onUrlChange={setTexdesignUrl}
          onUrlBlur={() => void handleTexdesignUrlBlur()}
          onEnabledChange={(enabled) => void handleTexdesignEnabledChange(enabled)}
        />
      </div>

      <section className="section clay-card generate-block">
        <div className="generate-block-actions">
          {STORES.map((store) => (
            <button
              key={store.id}
              type="button"
              className={`clay-btn generate-block-btn${generatingStore === store.id ? ' is-loading' : ''}`}
              onClick={() => void handleGenerate(store.id)}
              disabled={generatingStore !== null}
            >
              {generatingStore === store.id ? (
                <>
                  <span className="spinner" aria-hidden />
                  <span>Генерация {store.shortLabel}...</span>
                </>
              ) : (
                `Сгенерировать ${store.shortLabel}`
              )}
            </button>
          ))}
        </div>

        {STORES.map((store) => {
          const storeOutput = config.stores[store.id];
          if (!storeOutput.hasOutput.ozon && !storeOutput.hasOutput.wb) return null;

          return (
            <div
              key={store.id}
              className={`output-download-panel${downloadPanelShimmer ? ' is-shimmering' : ''}`}
              onAnimationEnd={(event) => {
                if (event.animationName === 'output-download-shine') {
                  setDownloadPanelShimmer(false);
                }
              }}
            >
              <p className="output-download-meta">
                {store.name}
                {storeOutput.outputGeneratedAt
                  ? ` · ${new Date(storeOutput.outputGeneratedAt).toLocaleString('ru-RU')}`
                  : ''}
              </p>
              <div className="output-download-actions">
                {storeOutput.hasOutput.ozon && (
                  <a
                    className="clay-btn clay-btn-secondary output-download-btn"
                    href={api.downloadUrl(store.id, 'ozon')}
                  >
                    {store.shortLabel} Ozon
                  </a>
                )}
                {storeOutput.hasOutput.wb && (
                  <a
                    className="clay-btn clay-btn-secondary output-download-btn"
                    href={api.downloadUrl(store.id, 'wb')}
                  >
                    {store.shortLabel} WB
                  </a>
                )}
              </div>
            </div>
          );
        })}

        {error && <span className="text-error">{error}</span>}
      </section>
    </div>
  );
}
