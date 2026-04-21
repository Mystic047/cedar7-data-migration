import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { discoveryApi, type Side } from '@/api/discovery';
import { extractApiError } from '@/api/client';
import type { TableInfo } from '@/api/discovery.types';
import { TableDetailDrawer } from './TableDetailDrawer';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { cn } from '@/lib/cn';

function qualityTone(score: number): 'success' | 'warning' | 'danger' {
  if (score >= 80) return 'success';
  if (score >= 50) return 'warning';
  return 'danger';
}

export function DiscoverSourcePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [side, setSide] = useState<Side>('source');
  const [selected, setSelected] = useState<{ schema: string; table: string } | null>(null);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['discovery', id, side, 'tables'],
    queryFn: () => discoveryApi.listTables(id, side),
    enabled: !!id,
  });

  const tables = data ?? [];
  const totalRows = tables.reduce((a, t) => a + (t.rowCount ?? 0), 0);
  const withPk = tables.filter((t) => t.hasPrimaryKey).length;

  if (error) {
    toast.error('Discovery failed', { description: extractApiError(error) });
  }

  const columns = useMemo<ColumnDef<TableInfo>[]>(
    () => [
      {
        accessorKey: 'schema',
        header: 'Schema',
        size: 140,
        cell: ({ getValue }) => (
          <span className="font-mono text-xs text-fg-muted">{getValue<string>()}</span>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Table',
        cell: ({ getValue }) => (
          <span className="font-medium">{getValue<string>()}</span>
        ),
      },
      {
        accessorKey: 'rowCount',
        header: 'Rows',
        size: 140,
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.rowCount.toLocaleString()}
            {row.original.approximate && (
              <span className="ml-1 text-[10px] text-fg-subtle">~</span>
            )}
          </span>
        ),
      },
      {
        accessorKey: 'hasPrimaryKey',
        header: 'PK',
        size: 70,
        cell: ({ getValue }) =>
          getValue<boolean>() ? (
            <Icon icon="mdi:key-variant" className="text-base text-warning" />
          ) : (
            <Icon icon="mdi:key-outline" className="text-base text-fg-subtle/60" />
          ),
      },
      {
        accessorKey: 'qualityScore',
        header: 'Quality',
        size: 150,
        cell: ({ getValue }) => {
          const value = Number(getValue<number>());
          return (
            <StatusPill tone={qualityTone(value)} withDot>
              {value}/100
            </StatusPill>
          );
        },
      },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-fg-subtle">
            <Icon icon="mdi:database-search-outline" />
            Discover / Step 2
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            Schema inventory
          </h1>
          <p className="text-sm text-fg-muted">
            Scan the {side} database and inspect tables, row counts and quality scores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border bg-bg-elevated p-0.5">
            {(['source', 'target'] as Side[]).map((v) => (
              <button
                key={v}
                onClick={() => setSide(v)}
                className={cn(
                  'rounded-sm px-3 py-1 text-xs font-medium capitalize transition-colors',
                  side === v
                    ? 'bg-bg-muted text-fg shadow-elevation-1'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                {v}
              </button>
            ))}
          </div>
          <Button
            variant="secondary"
            leftIcon={isFetching ? 'mdi:loading' : 'mdi:refresh'}
            loading={isFetching}
            onClick={() => refetch()}
          >
            {isFetching ? 'Scanning…' : 'Rescan'}
          </Button>
          <Button
            variant="primary"
            rightIcon="mdi:arrow-right"
            onClick={() => navigate(`/projects/${id}/mapping`)}
          >
            Continue to mapping
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon="mdi:table" label="Tables" value={tables.length.toLocaleString()} />
        <StatTile icon="mdi:counter" label="Total rows" value={totalRows.toLocaleString()} />
        <StatTile icon="mdi:key-variant" label="With primary key" value={`${withPk} / ${tables.length}`} />
        <StatTile
          icon="mdi:shield-check"
          label="Healthy (≥80)"
          value={`${tables.filter((t) => t.qualityScore >= 80).length}`}
          tone="success"
        />
      </div>

      <DataTable<TableInfo>
        data={tables}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Search tables by name or schema…"
        pageSize={25}
        onRowClick={(r) => setSelected({ schema: r.schema, table: r.name })}
        getRowId={(r) => `${r.schema}.${r.name}`}
        emptyState={
          <div className="p-6">
            <EmptyState
              icon="mdi:database-off-outline"
              title={`No ${side} tables found`}
              description={
                side === 'target'
                  ? 'The target database appears empty. Run the schema push on the target side first.'
                  : 'No tables discovered. Check source connection credentials and permissions.'
              }
              action={
                <Button
                  variant="secondary"
                  leftIcon="mdi:refresh"
                  onClick={() => refetch()}
                >
                  Retry scan
                </Button>
              }
            />
          </div>
        }
      />

      <TableDetailDrawer
        projectId={id}
        side={side}
        schema={selected?.schema ?? null}
        table={selected?.table ?? null}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}

function StatTile({
  icon,
  label,
  value,
  tone,
}: {
  icon: string;
  label: string;
  value: string;
  tone?: 'success';
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-bg-elevated px-4 py-3">
      <div
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-md',
          tone === 'success'
            ? 'bg-success-subtle text-success'
            : 'bg-bg-muted text-fg-muted',
        )}
      >
        <Icon icon={icon} className="text-lg" />
      </div>
      <div className="flex flex-col leading-tight">
        <span className="text-[10px] font-mono uppercase tracking-widest text-fg-subtle">
          {label}
        </span>
        <span className="font-display text-lg font-semibold tabular-nums">{value}</span>
      </div>
    </div>
  );
}
