'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';

/** Rows per page for every list in the workspace. */
export const PAGE_SIZE = 8;

/** Page numbers to show: first, last, the current page and its neighbours. */
export function visiblePages(page: number, pageCount: number): Array<number | 'gap'> {
  const wanted = new Set([0, pageCount - 1, page - 1, page, page + 1]);
  const list: Array<number | 'gap'> = [];
  for (let index = 0; index < pageCount; index += 1) {
    if (!wanted.has(index)) continue;
    const previous = list[list.length - 1];
    if (typeof previous === 'number' && index - previous > 1) list.push('gap');
    list.push(index);
  }
  return list;
}

export function Pagination({
  page,
  pageCount,
  onPageChange,
  label = 'Pagination',
  compact = false,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  label?: string;
  /** Small arrows with "1 of 3", for panels on the dashboard. */
  compact?: boolean;
}) {
  if (pageCount <= 1) return null;
  if (compact)
    return (
      <nav className="ui-pagination is-compact" aria-label={label}>
        <span>
          {page + 1} of {pageCount}
        </span>
        <button
          type="button"
          className="ui-pagination-step"
          aria-label="Previous page"
          disabled={page === 0}
          onClick={() => onPageChange(Math.max(0, page - 1))}
        >
          <ArrowLeft size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="ui-pagination-step"
          aria-label="Next page"
          disabled={page >= pageCount - 1}
          onClick={() => onPageChange(Math.min(pageCount - 1, page + 1))}
        >
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </nav>
    );
  return (
    <nav className="ui-pagination" aria-label={label}>
      <button
        type="button"
        className="ui-pagination-step"
        disabled={page === 0}
        onClick={() => onPageChange(Math.max(0, page - 1))}
      >
        <ArrowLeft size={15} aria-hidden="true" />
        <span>Previous</span>
      </button>
      <div className="ui-pagination-pages">
        {visiblePages(page, pageCount).map((item, index) =>
          item === 'gap' ? (
            <span key={`gap-${index}`} aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={item === page ? 'active' : ''}
              aria-current={item === page ? 'page' : undefined}
              aria-label={`Page ${item + 1}`}
              onClick={() => onPageChange(item)}
            >
              {item + 1}
            </button>
          ),
        )}
      </div>
      <button
        type="button"
        className="ui-pagination-step"
        disabled={page >= pageCount - 1}
        onClick={() => onPageChange(Math.min(pageCount - 1, page + 1))}
      >
        <span>Next</span>
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </nav>
  );
}
