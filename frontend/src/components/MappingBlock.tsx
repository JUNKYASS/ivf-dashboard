import { api } from '../api/client';
import type { MappingFileInfo, StoreId } from '../types';
import { FileUploadField } from './FileUploadField';
import { CollapsibleSection } from './CollapsibleSection';

type Props = {
  storeId: StoreId;
  mappingFile: MappingFileInfo;
  hasMapping: boolean;
  mappingSharedFromIvf?: boolean;
  file: File | null;
  uploading?: boolean;
  onFileChange: (file: File | null) => void;
};

export function MappingBlock({
  storeId,
  mappingFile,
  hasMapping,
  mappingSharedFromIvf = false,
  file,
  uploading = false,
  onFileChange,
}: Props) {
  const summary =
    mappingSharedFromIvf ? (
      hasMapping && mappingFile ? (
        <>
          Общий с IVF: <strong>{mappingFile.originalFileName}</strong>
          {' · '}
          префикс артикула <strong>2</strong>
        </>
      ) : (
        <span className="text-warning">Сначала загрузите mapping в кабинете IVF</span>
      )
    ) : hasMapping && mappingFile ? (
      <>
        <strong>{mappingFile.originalFileName}</strong>
        {' · '}
        {new Date(mappingFile.uploadedAt).toLocaleString('ru-RU')}
      </>
    ) : (
      <span className="text-warning">Файл не загружен</span>
    );

  return (
    <CollapsibleSection title="Файл соответствия артикулов (mapping)" summary={summary}>
      {mappingSharedFromIvf ? (
        <p className="section-hint">
          Отдельный mapping для ТК не нужен: парсер и заказы читают файл IVF и подставляют префикс{' '}
          <strong>2</strong> в артикулы маркетплейса.
        </p>
      ) : (
        <FileUploadField
          file={file}
          accept=".xlsx"
          placeholder="Загрузить mapping-файл"
          loadedFileName={hasMapping && mappingFile ? mappingFile.originalFileName : null}
          loadedFileMeta={
            hasMapping && mappingFile
              ? `Загружен: ${new Date(mappingFile.uploadedAt).toLocaleString('ru-RU')}`
              : null
          }
          downloadHref={hasMapping ? api.downloadMappingUrl(storeId) : null}
          onChange={onFileChange}
        />
      )}
      {mappingSharedFromIvf && hasMapping && mappingFile && (
        <p className="section-hint">
          <a href={api.downloadMappingUrl('ivf')}>Скачать тот же файл</a>
          {' · '}
          обновлён {new Date(mappingFile.uploadedAt).toLocaleString('ru-RU')}
        </p>
      )}
      {!mappingSharedFromIvf && uploading && (
        <p className="warehouse-stock-uploading">Загрузка файла...</p>
      )}
    </CollapsibleSection>
  );
}
