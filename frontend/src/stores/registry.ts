export type StoreId = 'ivf' | 'tk';

export type StoreDefinition = {
  id: StoreId;
  name: string;
  shortLabel: string;
  settingsDescription: string;
  marketplaceArticlePrefix: string;
};

export const STORES: StoreDefinition[] = [
  {
    id: 'ivf',
    name: 'IVANOVOFABRIC',
    shortLabel: 'IVF',
    settingsDescription: 'Настройки кабинета',
    marketplaceArticlePrefix: '',
  },
  {
    id: 'tk',
    name: 'ТВОЙКРОЙ',
    shortLabel: 'ТК',
    settingsDescription: 'Настройки кабинета',
    marketplaceArticlePrefix: '2',
  },
];

export function getStoreDefinition(storeId: StoreId): StoreDefinition {
  const store = STORES.find((item) => item.id === storeId);
  if (!store) throw new Error(`Unknown store: ${storeId}`);
  return store;
}
