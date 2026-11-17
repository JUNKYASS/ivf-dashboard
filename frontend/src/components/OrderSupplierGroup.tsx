import { useEffect, useRef, useState } from 'react';
import { getStoreDefinition } from '../stores/registry';
import type { FabricSaleType, OrderGroup, OrderRow } from '../types';
import {
  buildStoreGroupedSupplierCopyLines,
  formatOrderRowForCopy,
  sortRowsForSupplierCopy,
} from '../utils/fabricMaterial';
import { isBeddingOrderRow } from '../utils/beddingArticle';
import { fabricSaleTypeLabel, splitRowsByFabricSaleType } from '../utils/fabricSaleType';
import { getFabricSplitMode } from '../utils/orderGroupLayout';
import { copyToClipboard } from '../utils/copyToClipboard';
import { getSupplierOrderQuantity } from '../utils/warehouseStock';
import { CollapsibleSection } from './CollapsibleSection';

const POSTING_PREVIEW_LIMIT = 3;
const COPY_SUCCESS_DURATION_MS = 2000;
const SUPPLIER_COPY_LABEL = 'Скопировать арт. поставщика';

function PostingNumbers({ numbers }: { numbers: string[] }) {
  const [expanded, setExpanded] = useState(false);

  if (numbers.length === 0) return <span>—</span>;

  const preview = numbers.slice(0, POSTING_PREVIEW_LIMIT);
  const hiddenCount = numbers.length - POSTING_PREVIEW_LIMIT;

  return (
    <span className="posting-numbers">
      {expanded ? (
        numbers.map((number, index) => (
          <span key={`${number}-${index}`} className="posting-number-line">
            {number}
          </span>
        ))
      ) : (
        preview.join(', ')
      )}
      {!expanded && hiddenCount > 0 && (
        <button type="button" className="link-btn posting-numbers-toggle" onClick={() => setExpanded(true)}>
          ещё {hiddenCount}
        </button>
      )}
      {expanded && numbers.length > POSTING_PREVIEW_LIMIT && (
        <button type="button" className="link-btn posting-numbers-toggle" onClick={() => setExpanded(false)}>
          свернуть
        </button>
      )}
    </span>
  );
}

function FabricTypeBadge({ type }: { type: FabricSaleType }) {
  return (
    <span className={`fabric-type-badge fabric-type-badge-${type}`}>
      {fabricSaleTypeLabel(type)}
    </span>
  );
}

function BeddingBadge() {
  return <span className="product-kind-badge product-kind-badge-bedding">постель</span>;
}

function OrderArticleBadges({
  row,
  showFabricTypeBadge,
}: {
  row: OrderRow;
  showFabricTypeBadge: boolean;
}) {
  return (
    <div className="order-article-badges-row">
      <span className={`order-store-badge order-store-badge-${row.storeId}`}>
        {getStoreDefinition(row.storeId).shortLabel}
      </span>
      {showFabricTypeBadge && row.fabricSaleType && (
        <FabricTypeBadge type={row.fabricSaleType} />
      )}
      {isBeddingOrderRow(row) && <BeddingBadge />}
    </div>
  );
}

function ProductImageLightbox({
  src,
  alt,
  onClose,
}: {
  src: string;
  alt: string;
  onClose: () => void;
}) {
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
    <div
      className="order-product-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={onClose}
    >
      <button
        type="button"
        className="order-product-lightbox-close"
        aria-label="Закрыть"
        onClick={onClose}
      >
        ×
      </button>
      <img
        className="order-product-lightbox-image"
        src={src}
        alt={alt}
      />
    </div>
  );
}

function ProductThumb({ src, alt }: { src: string | null; alt: string }) {
  const [open, setOpen] = useState(false);

  if (!src) {
    return <span className="order-product-thumb order-product-thumb-empty" aria-hidden />;
  }

  return (
    <>
      <button
        type="button"
        className="order-product-thumb-btn"
        onClick={() => setOpen(true)}
        aria-label={`Открыть фото: ${alt}`}
      >
        <img
          className="order-product-thumb"
          src={src}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
        />
      </button>
      {open && <ProductImageLightbox src={src} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}

function prepareRowsForCopy(
  rows: OrderRow[],
  warehouseStockEnabled: boolean,
  useSupplierSort: boolean,
  groupKey?: string,
): OrderRow[] {
  const prepared = rows
    .map((row) => ({
      ...row,
      quantity: warehouseStockEnabled
        ? getSupplierOrderQuantity(row.quantity, row.warehouseStock)
        : row.quantity,
    }))
    .filter((row) => row.quantity > 0);

  return useSupplierSort
    ? sortRowsForSupplierCopy(prepared, { naturalArticleSort: groupKey === 'galtex' })
    : prepared;
}

async function copyRows(
  rows: OrderRow[],
  warehouseStockEnabled: boolean,
  getCopyAsMarketplace: (row: OrderRow) => boolean,
  groupKey?: string,
): Promise<'ok' | 'empty'> {
  const useSupplierSort = rows.some((row) => !getCopyAsMarketplace(row));
  const prepared = prepareRowsForCopy(rows, warehouseStockEnabled, false, groupKey);

  if (prepared.length === 0) return 'empty';

  const formattedLines = useSupplierSort
    ? buildStoreGroupedSupplierCopyLines(prepared, getCopyAsMarketplace, {
        naturalArticleSort: groupKey === 'galtex',
      })
    : prepared.map((row) => formatOrderRowForCopy(row, getCopyAsMarketplace(row)));
  const text = formattedLines.map((line) => line.text).join('\n');
  const html = formattedLines.map((line) => line.html).join('<br>');

  await copyToClipboard({ text, html });
  return 'ok';
}

function CopySuccessIcon() {
  return (
    <svg className="orders-copy-check" width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CopyRowsButton({
  label,
  rows,
  warehouseStockEnabled,
  getCopyAsMarketplace,
  groupKey,
  emptyMessage = 'Нет позиций для отгрузки у поставщика',
}: {
  label: string;
  rows: OrderRow[];
  warehouseStockEnabled: boolean;
  getCopyAsMarketplace: (row: OrderRow) => boolean;
  groupKey?: string;
  emptyMessage?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [showEmptyMessage, setShowEmptyMessage] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    },
    [],
  );

  const handleCopy = async () => {
    if (copied) return;

    setShowEmptyMessage(false);

    const result = await copyRows(rows, warehouseStockEnabled, getCopyAsMarketplace, groupKey);
    if (result === 'empty') {
      setShowEmptyMessage(true);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => setShowEmptyMessage(false), COPY_SUCCESS_DURATION_MS);
      return;
    }

    setCopied(true);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => setCopied(false), COPY_SUCCESS_DURATION_MS);
  };

  return (
    <div className="orders-copy-wrap">
      <button
        type="button"
        className={`clay-btn clay-btn-secondary orders-copy-btn${copied ? ' is-copied' : ''}`}
        disabled={copied}
        onClick={() => void handleCopy()}
      >
        <span className="orders-copy-btn-label" aria-hidden={copied}>
          {label}
        </span>
        <span className="orders-copy-btn-label orders-copy-btn-success" aria-hidden={!copied}>
          <span className="orders-copy-btn-success-inner">
            Скопировано
            <CopySuccessIcon />
          </span>
        </span>
      </button>
      {showEmptyMessage && (
        <span className="orders-copy-empty-msg" role="status" aria-live="polite">
          {emptyMessage}
        </span>
      )}
    </div>
  );
}

function OrdersTable({
  rows,
  warehouseStockEnabled,
  showBadges,
}: {
  rows: OrderRow[];
  warehouseStockEnabled: boolean;
  showBadges: boolean;
}) {
  const [expandedArticles, setExpandedArticles] = useState<Set<string>>(new Set());

  const toggleExpanded = (article: string) => {
    setExpandedArticles((prev) => {
      const next = new Set(prev);
      if (next.has(article)) {
        next.delete(article);
      } else {
        next.add(article);
      }
      return next;
    });
  };

  return (
    <div className="orders-table-wrap">
      <table className="orders-table">
        <colgroup>
          <col className="orders-col-marketplace" />
          <col className="orders-col-supplier" />
          <col className="orders-col-qty" />
          {warehouseStockEnabled && <col className="orders-col-warehouse" />}
          <col className="orders-col-postings" />
        </colgroup>
        <thead>
          <tr>
            <th>Артикул маркетплейса</th>
            <th>Артикул поставщика</th>
            <th>Кол-во</th>
            {warehouseStockEnabled && <th>Наш склад</th>}
            <th className="orders-table-postings">Номера отправлений</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.storeId}:${row.marketplaceArticle}`}>
              <td>
                <div className="order-article-cell">
                  <div className="order-article-main">
                    <ProductThumb src={row.imageUrl} alt={row.marketplaceArticle} />
                    <div className="order-article-text">
                      <span
                        className="order-article-code"
                        title={row.productTitle ?? undefined}
                      >
                        {row.marketplaceArticle}
                      </span>
                      <OrderArticleBadges row={row} showFabricTypeBadge={showBadges} />
                    </div>
                  </div>
                </div>
              </td>
              <td className="orders-table-supplier">
                <span
                  className="orders-table-supplier-text"
                  title={row.supplierArticle ?? undefined}
                >
                  {row.supplierArticle ?? '—'}
                </span>
              </td>
              <td>{row.quantity}</td>
              {warehouseStockEnabled && (
                <td className={row.warehouseStock > 0 ? 'warehouse-stock-available' : undefined}>
                  {row.warehouseStock}
                </td>
              )}
              <td className="orders-table-postings">
                <PostingNumbers numbers={row.postingNumbers} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="orders-mobile-list">
        {rows.map((row) => {
          const hasDetails = Boolean(row.supplierArticle) || row.postingNumbers.length > 0;
          const expanded = expandedArticles.has(row.marketplaceArticle);

          return (
            <li key={`${row.storeId}:${row.marketplaceArticle}`} className="orders-mobile-card">
              <div className="orders-mobile-card-main">
                <ProductThumb src={row.imageUrl} alt={row.marketplaceArticle} />
                <div className="orders-mobile-article">
                  <span
                    className="order-article-code"
                    title={row.productTitle ?? undefined}
                  >
                    {row.marketplaceArticle}
                  </span>
                  <OrderArticleBadges row={row} showFabricTypeBadge={showBadges} />
                </div>
                <div className="orders-mobile-qty">
                  <span className="orders-mobile-qty-value">×{row.quantity}</span>
                  {warehouseStockEnabled && (
                    <span
                      className={`orders-mobile-warehouse${row.warehouseStock > 0 ? ' warehouse-stock-available' : ''
                        }`}
                    >
                      склад {row.warehouseStock}
                    </span>
                  )}
                </div>
              </div>

              {hasDetails && (
                <>
                  <button
                    type="button"
                    className="link-btn orders-mobile-toggle"
                    onClick={() => toggleExpanded(row.marketplaceArticle)}
                  >
                    {expanded ? 'Свернуть' : 'Подробнее'}
                  </button>
                  {expanded && (
                    <div className="orders-mobile-details">
                      {row.supplierArticle && (
                        <div className="orders-mobile-detail">
                          <span className="orders-mobile-detail-label">Арт. поставщика</span>
                          <span className="orders-mobile-detail-value">{row.supplierArticle}</span>
                        </div>
                      )}
                      {row.postingNumbers.length > 0 && (
                        <div className="orders-mobile-detail">
                          <span className="orders-mobile-detail-label">Отправления</span>
                          <span className="orders-mobile-detail-value">
                            <PostingNumbers numbers={row.postingNumbers} />
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FabricSubsection({
  title,
  rows,
  copyLabel,
  warehouseStockEnabled,
  getCopyAsMarketplace,
  showBadges,
  groupKey,
}: {
  title: string;
  rows: OrderRow[];
  copyLabel: string;
  warehouseStockEnabled: boolean;
  getCopyAsMarketplace: (row: OrderRow) => boolean;
  showBadges: boolean;
  groupKey: string;
}) {
  if (rows.length === 0) return null;

  return (
    <section className="orders-fabric-subsection">
      <div className="orders-fabric-subsection-header">
        <h4 className="orders-fabric-subsection-title">
          {title} ({rows.length} поз.)
        </h4>
        <CopyRowsButton
          label={copyLabel}
          rows={rows}
          warehouseStockEnabled={warehouseStockEnabled}
          getCopyAsMarketplace={getCopyAsMarketplace}
          groupKey={groupKey}
        />
      </div>
      <OrdersTable rows={rows} warehouseStockEnabled={warehouseStockEnabled} showBadges={showBadges} />
    </section>
  );
}

function FabricSplitGroup({
  group,
  warehouseStockEnabled,
  fabricOnly,
}: {
  group: OrderGroup;
  warehouseStockEnabled: boolean;
  fabricOnly: boolean;
}) {
  const { cuts, rolls, otherFabric, nonFabric } = splitRowsByFabricSaleType(group.rows);
  const supplierCopy = () => false;
  const marketplaceCopy = () => true;
  const unmappedFabricCopy = (row: OrderRow) => !row.supplierArticle;

  return (
    <>
      {fabricOnly && nonFabric.length > 0 && (
        <section className="orders-fabric-subsection">
          <div className="orders-fabric-subsection-header">
            <h4 className="orders-fabric-subsection-title">
              Прочие позиции ({nonFabric.length} поз.)
            </h4>
            <CopyRowsButton
              label="Скопировать арт. маркетплейса"
              rows={nonFabric}
              warehouseStockEnabled={warehouseStockEnabled}
              getCopyAsMarketplace={marketplaceCopy}
              groupKey={group.key}
            />
          </div>
          <OrdersTable
            rows={nonFabric}
            warehouseStockEnabled={warehouseStockEnabled}
            showBadges={false}
          />
        </section>
      )}

      <FabricSubsection
        title="Отрезы"
        rows={cuts}
        copyLabel={SUPPLIER_COPY_LABEL}
        warehouseStockEnabled={warehouseStockEnabled}
        getCopyAsMarketplace={fabricOnly ? unmappedFabricCopy : supplierCopy}
        showBadges
        groupKey={group.key}
      />
      <FabricSubsection
        title="Рулоны"
        rows={rolls}
        copyLabel={SUPPLIER_COPY_LABEL}
        warehouseStockEnabled={warehouseStockEnabled}
        getCopyAsMarketplace={fabricOnly ? unmappedFabricCopy : supplierCopy}
        showBadges
        groupKey={group.key}
      />
      <FabricSubsection
        title="Прочее"
        rows={otherFabric}
        copyLabel={SUPPLIER_COPY_LABEL}
        warehouseStockEnabled={warehouseStockEnabled}
        getCopyAsMarketplace={fabricOnly ? unmappedFabricCopy : supplierCopy}
        showBadges={false}
        groupKey={group.key}
      />
    </>
  );
}

function SimpleGroup({
  group,
  warehouseStockEnabled,
}: {
  group: OrderGroup;
  warehouseStockEnabled: boolean;
}) {
  return (
    <>
      <div className="orders-group-actions orders-fabric-subsection-toolbar">
        <CopyRowsButton
          label={
            group.copyMarketplaceArticles
              ? 'Скопировать арт. маркетплейса'
              : SUPPLIER_COPY_LABEL
          }
          rows={group.rows}
          warehouseStockEnabled={warehouseStockEnabled}
          getCopyAsMarketplace={() => group.copyMarketplaceArticles}
          groupKey={group.key}
        />
      </div>
      <OrdersTable rows={group.rows} warehouseStockEnabled={warehouseStockEnabled} showBadges={false} />
    </>
  );
}

type Props = {
  group: OrderGroup;
  warehouseStockEnabled: boolean;
};

export function OrderSupplierGroup({ group, warehouseStockEnabled }: Props) {
  const splitMode = getFabricSplitMode(group.key);

  return (
    <CollapsibleSection
      title={`${group.title} (${group.positionCount} поз., ${group.totalQuantity} шт.)`}
      defaultOpen
    >
      {splitMode === 'none' ? (
        <SimpleGroup group={group} warehouseStockEnabled={warehouseStockEnabled} />
      ) : (
        <FabricSplitGroup
          group={group}
          warehouseStockEnabled={warehouseStockEnabled}
          fabricOnly={splitMode === 'fabric-only'}
        />
      )}
    </CollapsibleSection>
  );
}
