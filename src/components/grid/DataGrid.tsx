import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { CellValue, ColumnSchema, DatasetPreview } from '@/types/dataset';

export interface DataGridProps {
  readonly preview: DatasetPreview;
}

interface SortState {
  readonly colIndex: number;
  readonly direction: 'asc' | 'desc';
}

function compareCells(a: CellValue, b: CellValue, col: ColumnSchema | undefined): number {
  const aEmpty = a === null || a === undefined || a === '';
  const bEmpty = b === null || b === undefined || b === '';
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  if (col?.inferredType === 'number' || col?.inferredType === 'integer') {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      return na - nb;
    }
  }

  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export function DataGrid({ preview }: DataGridProps) {
  const { t, formatNumber } = useI18n();
  const [sort, setSort] = useState<SortState | null>(null);
  const [filterText, setFilterText] = useState('');
  const parentRef = useRef<HTMLDivElement | null>(null);

  const visibleRows = useMemo<readonly (readonly CellValue[])[]>(() => {
    const query = filterText.trim().toLowerCase();
    const filtered = query
      ? preview.rows.filter((row) =>
          row.some((val) => val !== null && val !== undefined && String(val).toLowerCase().includes(query)),
        )
      : preview.rows;

    if (!sort) {
      return filtered;
    }

    const col = preview.columns[sort.colIndex];
    const dir = sort.direction === 'asc' ? 1 : -1;
    return [...filtered].sort((rowA, rowB) => {
      const valA = rowA[sort.colIndex] ?? null;
      const valB = rowB[sort.colIndex] ?? null;
      return compareCells(valA, valB, col) * dir;
    });
  }, [preview.rows, preview.columns, filterText, sort]);

  const rowVirtualizer = useVirtualizer({
    count: visibleRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 36,
    overscan: 8,
  });

  const toggleSort = (colIndex: number) => {
    setSort((prev) => {
      if (!prev || prev.colIndex !== colIndex) {
        return { colIndex, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { colIndex, direction: 'desc' };
      }
      return null;
    });
  };

  const virtualItems = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();
  const paddingTop = virtualItems.length > 0 ? (virtualItems[0]?.start ?? 0) : 0;
  const paddingBottom =
    virtualItems.length > 0
      ? totalSize - (virtualItems[virtualItems.length - 1]?.end ?? 0)
      : 0;

  return (
    <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 shadow-[var(--shadow-sm)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">{t.grid.title}</h2>
          <p className="mt-0.5 text-xs text-[var(--color-text-muted)] tabular-nums">
            {t.grid.showingPrefix} {formatNumber(visibleRows.length)} {t.grid.of}{' '}
            {formatNumber(preview.metadata.rowCount)} {t.grid.rowsSuffix}
          </p>
        </div>

        <label className="relative flex items-center">
          <Search
            className="pointer-events-none absolute start-2.5 h-3.5 w-3.5 text-[var(--color-text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={t.grid.filterPlaceholder}
            className="w-56 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-canvas)] py-1.5 ps-8 pe-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent)] focus:outline-none"
          />
        </label>
      </div>

      <div
        ref={parentRef}
        className="mt-4 max-h-[420px] overflow-auto rounded-lg border border-[var(--color-border)]"
      >
        <table className="w-full min-w-max border-collapse text-start text-xs">
          <thead className="sticky top-0 z-10 bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]">
            <tr>
              <th className="w-12 border-b border-[var(--color-border)] px-3 py-2 text-start font-mono-tabular text-[11px] font-medium text-[var(--color-text-muted)]">
                #
              </th>
              {preview.columns.map((col, colIdx) => {
                const isActive = sort?.colIndex === colIdx;
                return (
                  <th
                    key={col.id}
                    className="border-b border-[var(--color-border)] px-3 py-2 text-start font-semibold"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(colIdx)}
                      className="inline-flex items-center gap-1.5 hover:text-[var(--color-text-primary)] cursor-pointer"
                    >
                      <span>{col.name}</span>
                      <span className="rounded bg-[var(--color-bg-surface)] px-1 py-0.5 text-[10px] font-normal text-[var(--color-text-muted)]">
                        {col.inferredType}
                      </span>
                      {isActive && sort.direction === 'asc' ? (
                        <ArrowUp className="h-3 w-3" aria-hidden="true" />
                      ) : isActive && sort.direction === 'desc' ? (
                        <ArrowDown className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={preview.columns.length + 1}
                  className="px-4 py-8 text-center text-sm text-[var(--color-text-muted)]"
                >
                  {t.grid.noRows}
                </td>
              </tr>
            ) : (
              <>
                {paddingTop > 0 && (
                  <tr>
                    <td
                      colSpan={preview.columns.length + 1}
                      style={{ height: `${paddingTop}px` }}
                    />
                  </tr>
                )}
                {virtualItems.map((virtualRow) => {
                  const row = visibleRows[virtualRow.index];
                  if (!row) return null;
                  return (
                    <tr
                      key={virtualRow.index}
                      style={{ height: `${virtualRow.size}px` }}
                      className="bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-canvas)]"
                    >
                      <td className="px-3 py-1.5 font-mono-tabular text-[11px] text-[var(--color-text-muted)]">
                        {formatNumber(virtualRow.index + 1)}
                      </td>
                      {preview.columns.map((col, colIdx) => {
                        const value = row[colIdx] ?? null;
                        return (
                          <td
                            key={col.id}
                            className="max-w-[260px] truncate px-3 py-1.5 text-[var(--color-text-primary)]"
                          >
                            {value === null || value === undefined || value === '' ? (
                              <span className="rounded bg-[var(--color-bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-text-muted)]">
                                {t.grid.nullBadge}
                              </span>
                            ) : (
                              <span
                                className={
                                  col.inferredType === 'number' || col.inferredType === 'integer'
                                    ? 'font-mono-tabular'
                                    : ''
                                }
                              >
                                {String(value)}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                {paddingBottom > 0 && (
                  <tr>
                    <td
                      colSpan={preview.columns.length + 1}
                      style={{ height: `${paddingBottom}px` }}
                    />
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
