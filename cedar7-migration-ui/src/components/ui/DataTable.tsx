import { useMemo, useState, type ReactNode } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type Row,
  type SortingState,
} from '@tanstack/react-table';
import { Icon } from '@iconify/react';
import { cn } from '@/lib/cn';
import { Skeleton } from './Skeleton';
import { EmptyState } from './EmptyState';

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  loading?: boolean;
  /** Enable the built-in search box above the grid. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Rows per page (default 25). Pass 0 to disable pagination. */
  pageSize?: number;
  /** Call when a row is clicked. Receives the original row data. */
  onRowClick?: (row: T) => void;
  /** Extracts a stable id per row for keying & selection. */
  getRowId?: (row: T, index: number) => string;
  /** Rendered when data is empty and not loading. */
  emptyState?: ReactNode;
  /** Optional sticky footer cells per-column (e.g. totals). */
  footer?: ReactNode;
  /** Additional className for the outer container. */
  className?: string;
  /** Dense row height (36px vs 44px). */
  dense?: boolean;
}

/**
 * Primary data grid used across the app. TanStack-powered, Tailwind-styled.
 * Replaces DevExtreme DataGrid with a leaner, theme-aware component.
 */
export function DataTable<T>({
  data,
  columns,
  loading,
  searchable = true,
  searchPlaceholder = 'Search…',
  pageSize = 25,
  onRowClick,
  getRowId,
  emptyState,
  footer,
  className,
  dense,
}: DataTableProps<T>) {
  const [globalFilter, setGlobalFilter] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);

  const table = useReactTable({
    data,
    columns,
    state: { globalFilter, sorting },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: pageSize > 0 ? getPaginationRowModel() : undefined,
    getRowId: getRowId ? (row, i) => getRowId(row, i) : undefined,
    initialState: pageSize > 0 ? { pagination: { pageSize } } : undefined,
    globalFilterFn: 'includesString',
  });

  const totalFiltered = table.getFilteredRowModel().rows.length;
  const totalAll = data.length;

  const rowHeight = dense ? 'h-9' : 'h-11';

  const pageRows = pageSize > 0 ? table.getRowModel().rows : table.getFilteredRowModel().rows;

  const headerCells = useMemo(() => table.getHeaderGroups(), [table, sorting, columns]);

  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden rounded-lg border border-border bg-bg-elevated',
        className,
      )}
    >
      {/* Toolbar */}
      {searchable && (
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-3 py-2">
          <div className="relative flex-1 max-w-sm">
            <Icon
              icon="mdi:magnify"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-subtle"
            />
            <input
              type="text"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-8 w-full rounded-md border border-border bg-bg-subtle pl-8 pr-3 text-sm text-fg placeholder:text-fg-subtle outline-none focus:border-accent focus:shadow-focus-accent"
            />
          </div>
          <div className="text-xs text-fg-subtle tabular-nums">
            {globalFilter
              ? `${totalFiltered} of ${totalAll}`
              : `${totalAll} ${totalAll === 1 ? 'row' : 'rows'}`}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            {headerCells.map((hg) => (
              <tr key={hg.id} className="border-b border-border-subtle bg-bg-subtle/50">
                {hg.headers.map((h) => {
                  const canSort = h.column.getCanSort();
                  const sortDir = h.column.getIsSorted();
                  return (
                    <th
                      key={h.id}
                      style={{ width: h.getSize() !== 150 ? h.getSize() : undefined }}
                      className={cn(
                        'h-10 px-3 text-left text-[11px] font-semibold uppercase tracking-wide text-fg-muted',
                        canSort && 'cursor-pointer select-none hover:text-fg',
                      )}
                      onClick={canSort ? h.column.getToggleSortingHandler() : undefined}
                    >
                      <span className="inline-flex items-center gap-1">
                        {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                        {canSort && (
                          <Icon
                            icon={
                              sortDir === 'asc'
                                ? 'mdi:arrow-up'
                                : sortDir === 'desc'
                                ? 'mdi:arrow-down'
                                : 'mdi:unfold-more-horizontal'
                            }
                            className={cn(
                              'text-sm',
                              sortDir ? 'text-accent' : 'text-fg-subtle/60',
                            )}
                          />
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>

          <tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-border-subtle">
                  {columns.map((_c, j) => (
                    <td key={j} className={cn(rowHeight, 'px-3 align-middle')}>
                      <Skeleton className="h-4 w-full max-w-[200px]" />
                    </td>
                  ))}
                </tr>
              ))
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-0">
                  {emptyState ?? (
                    <div className="p-6">
                      <EmptyState title="No results" description="Try adjusting your search or filters." />
                    </div>
                  )}
                </td>
              </tr>
            ) : (
              pageRows.map((row: Row<T>) => (
                <tr
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  className={cn(
                    'border-b border-border-subtle transition-colors',
                    onRowClick && 'cursor-pointer hover:bg-bg-subtle',
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={cn(rowHeight, 'px-3 align-middle text-fg')}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>

          {footer && (
            <tfoot className="border-t border-border-subtle bg-bg-subtle/40 text-xs text-fg-muted">
              {footer}
            </tfoot>
          )}
        </table>
      </div>

      {/* Pagination */}
      {pageSize > 0 && !loading && pageRows.length > 0 && (
        <div className="flex items-center justify-between gap-3 border-t border-border-subtle px-3 py-2 text-xs text-fg-muted">
          <div className="tabular-nums">
            Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() || 1}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-border hover:bg-bg-muted disabled:opacity-40 disabled:pointer-events-none"
              aria-label="First page"
            >
              <Icon icon="mdi:chevron-double-left" />
            </button>
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-border hover:bg-bg-muted disabled:opacity-40 disabled:pointer-events-none"
              aria-label="Previous page"
            >
              <Icon icon="mdi:chevron-left" />
            </button>
            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-border hover:bg-bg-muted disabled:opacity-40 disabled:pointer-events-none"
              aria-label="Next page"
            >
              <Icon icon="mdi:chevron-right" />
            </button>
            <button
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-border hover:bg-bg-muted disabled:opacity-40 disabled:pointer-events-none"
              aria-label="Last page"
            >
              <Icon icon="mdi:chevron-double-right" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
