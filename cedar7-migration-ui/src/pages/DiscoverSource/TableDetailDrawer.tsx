import { useMemo } from 'react';
import { Drawer, IconButton } from '@mui/material';
import { Icon } from '@iconify/react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { discoveryApi, type Side } from '@/api/discovery';
import { extractApiError } from '@/api/client';
import type { ColumnInfo } from '@/api/discovery.types';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill } from '@/components/ui/StatusPill';
import { Skeleton } from '@/components/ui/Skeleton';

interface Props {
  projectId: string;
  side: Side;
  schema: string | null;
  table: string | null;
  onClose: () => void;
}

export function TableDetailDrawer({ projectId, side, schema, table, onClose }: Props) {
  const open = Boolean(schema && table);
  const { data, isLoading, error } = useQuery({
    queryKey: ['discovery', projectId, side, schema, table, 'details'],
    queryFn: () => discoveryApi.describe(projectId, schema!, table!, side, 10),
    enabled: open,
  });

  const columnDefs = useMemo<ColumnDef<ColumnInfo>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Column',
        cell: ({ getValue }) => <span className="font-medium">{getValue<string>()}</span>,
      },
      {
        accessorKey: 'dataType',
        header: 'Type',
        size: 150,
        cell: ({ getValue }) => (
          <span className="font-mono text-xs text-fg-muted">{getValue<string>()}</span>
        ),
      },
      {
        accessorKey: 'isPrimaryKey',
        header: 'PK',
        size: 60,
        cell: ({ getValue }) =>
          getValue<boolean>() ? (
            <Icon icon="mdi:key-variant" className="text-warning" />
          ) : null,
      },
      {
        id: 'fk',
        header: 'FK',
        size: 180,
        cell: ({ row }) =>
          row.original.isForeignKey ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-accent">
              <Icon icon="mdi:link-variant" />
              {row.original.referencedTable}.{row.original.referencedColumn}
            </span>
          ) : null,
      },
      {
        accessorKey: 'nullable',
        header: 'Null',
        size: 60,
        cell: ({ getValue }) => (
          <StatusPill tone={getValue<boolean>() ? 'neutral' : 'draft'}>
            {getValue<boolean>() ? 'YES' : 'NO'}
          </StatusPill>
        ),
      },
      {
        accessorKey: 'nullPercent',
        header: 'Null %',
        size: 80,
        cell: ({ getValue }) => {
          const v = getValue<number | undefined>();
          return (
            <span className="tabular-nums text-xs text-fg-muted">
              {typeof v === 'number' ? `${v.toFixed(1)}%` : '—'}
            </span>
          );
        },
      },
    ],
    [],
  );

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: '100%', md: 760 },
          backgroundColor: 'transparent',
          backgroundImage: 'none',
        },
      }}
    >
      <div className="flex h-full flex-col bg-bg">
        <div className="flex items-start justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-fg-subtle">
              Table detail · {side}
            </div>
            <div className="mt-1 font-display text-lg font-semibold">
              <span className="text-fg-muted">{schema}.</span>
              {table}
            </div>
            {data && (
              <div className="mt-1.5 flex items-center gap-3 text-xs text-fg-muted">
                <span className="tabular-nums">
                  {data.table.rowCount.toLocaleString()} rows
                  {data.table.approximate ? ' ~' : ''}
                </span>
                <span className="text-fg-subtle">·</span>
                <span>Quality {data.table.qualityScore}/100</span>
              </div>
            )}
          </div>
          <IconButton
            onClick={onClose}
            sx={{ color: 'var(--c-fg-muted)' }}
            size="small"
          >
            <Icon icon="mdi:close" />
          </IconButton>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
          {isLoading && (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          )}

          {error && (
            <div className="rounded-md border border-danger/40 bg-danger-subtle/50 px-3 py-2 text-sm text-danger">
              {extractApiError(error)}
            </div>
          )}

          {data && (
            <>
              <section>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-fg-muted">
                  Incremental candidates
                </h3>
                {data.incrementalCandidates.length === 0 ? (
                  <p className="text-xs text-fg-subtle">None detected.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {data.incrementalCandidates.map((c) => (
                      <StatusPill key={c} tone="accent">
                        <Icon icon="mdi:clock-outline" className="text-[12px]" />
                        {c}
                      </StatusPill>
                    ))}
                  </div>
                )}
              </section>

              <section>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-fg-muted">
                  Columns ({data.columns.length})
                </h3>
                <DataTable<ColumnInfo>
                  data={data.columns}
                  columns={columnDefs}
                  searchable={false}
                  pageSize={0}
                  dense
                  getRowId={(r) => r.name}
                />
              </section>

              <section>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-fg-muted">
                  Sample rows ({data.sample.length})
                </h3>
                {data.sample.length === 0 ? (
                  <p className="text-xs text-fg-subtle">No rows.</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-border bg-bg-elevated">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border-subtle bg-bg-subtle/50">
                          {Object.keys(data.sample[0] ?? {}).map((k) => (
                            <th
                              key={k}
                              className="whitespace-nowrap px-3 py-2 text-left font-mono text-[10px] uppercase tracking-wide text-fg-subtle"
                            >
                              {k}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {data.sample.map((row, i) => (
                          <tr
                            key={i}
                            className="border-b border-border-subtle last:border-0"
                          >
                            {Object.values(row as Record<string, unknown>).map((v, j) => (
                              <td
                                key={j}
                                className="whitespace-nowrap px-3 py-1.5 font-mono text-fg"
                              >
                                {v == null ? (
                                  <span className="text-fg-subtle italic">NULL</span>
                                ) : (
                                  String(v)
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </Drawer>
  );
}
