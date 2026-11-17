export type StoreId = 'ivf' | 'tk';

export type StoreDefinition = {
  id: StoreId;
  name: string;
  shortLabel: string;
  /** Заголовок в буфере при копировании артикулов поставщика */
  supplierCopyLegalName: string;
  settingsDescription: string;
  marketplaceArticlePrefix: string;
};

export const STORES: StoreDefinition[] = [
  {
    id: 'ivf',
    name: 'IVANOVOFABRIC',
    shortLabel: 'IVF',
    supplierCopyLegalName: 'ИП Михайличенко',
    settingsDescription: 'Настройки кабинета',
    marketplaceArticlePrefix: '',
  },
  {
    id: 'tk',
    name: 'ТВОЙКРОЙ',
    shortLabel: 'ТК',
    supplierCopyLegalName: 'ИП Редькин',
    settingsDescription: 'Настройки кабинета',
    marketplaceArticlePrefix: '2',
  },
];

export const STORE_IDS_SUPPLIER_COPY_ORDER: StoreId[] = ['ivf', 'tk'];

export function getStoreDefinition(storeId: StoreId): StoreDefinition {
  const store = STORES.find((item) => item.id === storeId);
  if (!store) throw new Error(`Unknown store: ${storeId}`);
  return store;
}
