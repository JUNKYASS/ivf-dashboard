import { useEffect } from 'react';
import { FileUploadField } from './FileUploadField';

type Props = {
  file: File | null;
  busy: boolean;
  onFile: (file: File | null) => void;
  onClose: () => void;
  onUpload: () => void;
};

export function StockExcelDialog({ file, busy, onFile, onClose, onUpload }: Props) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div className="stock-excel-overlay" onClick={onClose}>
      <div
        className="clay-card stock-excel-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-excel-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="stock-excel-dialog-head">
          <h2 id="stock-excel-title">Загрузить Excel</h2>
          <button type="button" className="stock-excel-close" aria-label="Закрыть" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="section-hint">Колонки: артикул; количество</p>
        <FileUploadField file={file} onChange={onFile} placeholder="Excel: артикул и количество" />
        <div className="stock-excel-actions">
          <button type="button" className="clay-btn" disabled={busy || !file} onClick={onUpload}>
            Загрузить
          </button>
          <button type="button" className="clay-btn clay-btn-secondary" onClick={onClose}>
            Отмена
          </button>
        </div>
      </div>
    </div>
  );
}
