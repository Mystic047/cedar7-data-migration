import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { projectsApi } from '@/api/projects';
import { extractApiError } from '@/api/client';
import type { Project, ProjectStatus } from '@/api/types';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';

const STATUS_TONE: Record<ProjectStatus, 'draft' | 'accent' | 'success' | 'warning'> = {
  DRAFT: 'draft',
  ACTIVE: 'accent',
  COMPLETED: 'success',
  ARCHIVED: 'warning',
};

function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '—';
  const diff = Date.now() - then;
  const sec = Math.round(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.round(hr / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function ProjectListPage() {
  const navigate = useNavigate();
  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list(),
  });

  const columns = useMemo<ColumnDef<Project>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <div className="flex flex-col leading-tight">
            <span className="font-medium text-fg">{row.original.name}</span>
            <span className="font-mono text-[10px] uppercase tracking-wide text-fg-subtle">
              {row.original.id.slice(0, 8)}
            </span>
          </div>
        ),
      },
      {
        id: 'flow',
        header: 'Source → Target',
        cell: ({ row }) => (
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded border border-border bg-bg-subtle px-1.5 py-0.5 font-mono uppercase">
              {row.original.sourceType}
            </span>
            <Icon icon="mdi:arrow-right" className="text-fg-subtle" />
            <span className="rounded border border-border bg-bg-subtle px-1.5 py-0.5 font-mono uppercase">
              {row.original.targetType}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ getValue }) => {
          const s = getValue<ProjectStatus>();
          return (
            <StatusPill tone={STATUS_TONE[s]} withDot={s === 'ACTIVE'}>
              {s}
            </StatusPill>
          );
        },
      },
      {
        accessorKey: 'createdBy',
        header: 'Created by',
        cell: ({ getValue }) => (
          <span className="text-sm text-fg-muted">{(getValue<string | null>()) ?? '—'}</span>
        ),
      },
      {
        accessorKey: 'updatedAt',
        header: 'Updated',
        cell: ({ getValue }) => (
          <span className="text-sm text-fg-muted tabular-nums">
            {formatRelative(getValue<string>())}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              leftIcon="mdi:pencil-outline"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/projects/${row.original.id}/edit`);
              }}
              title="Edit project"
            />
            <Icon icon="mdi:chevron-right" className="text-fg-subtle" />
          </div>
        ),
      },
    ],
    [navigate],
  );

  const projects = data ?? [];
  const activeCount = projects.filter((p) => p.status === 'ACTIVE').length;
  const draftCount = projects.filter((p) => p.status === 'DRAFT').length;
  const completedCount = projects.filter((p) => p.status === 'COMPLETED').length;

  if (error) {
    toast.error('Failed to load projects', { description: extractApiError(error) });
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Hero / title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-fg-subtle">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent animate-pulse-dot" />
            Workspace
          </div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
            Migration projects
          </h1>
          <p className="text-sm text-fg-muted">
            Configure, validate and execute on-prem to cloud CMMS data migrations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            leftIcon={isFetching ? 'mdi:loading' : 'mdi:refresh'}
            loading={isFetching}
            disabled={isFetching}
            onClick={() => window.location.reload()}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            leftIcon="mdi:plus"
            onClick={() => navigate('/projects/new')}
          >
            New project
          </Button>
        </div>
      </div>

      {/* Stat strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Total" value={projects.length} icon="mdi:folder-multiple-outline" />
        <StatTile label="Active" value={activeCount} icon="mdi:progress-clock" tone="accent" />
        <StatTile label="Draft" value={draftCount} icon="mdi:file-edit-outline" />
        <StatTile label="Completed" value={completedCount} icon="mdi:check-all" tone="success" />
      </div>

      {/* Table */}
      <DataTable<Project>
        data={projects}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Search projects by name…"
        onRowClick={(p) => navigate(`/projects/${p.id}/connections`)}
        getRowId={(p) => p.id}
        emptyState={
          <div className="p-6">
            <EmptyState
              icon="mdi:database-plus-outline"
              title="No migration projects yet"
              description="Create your first project to connect a source database, scan its schema, and begin configuring field mappings."
              action={
                <Button
                  variant="primary"
                  leftIcon="mdi:plus"
                  onClick={() => navigate('/projects/new')}
                >
                  Create first project
                </Button>
              }
            />
          </div>
        }
      />
    </div>
  );
}

function StatTile({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: number;
  icon: string;
  tone?: 'accent' | 'success';
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-bg-elevated px-4 py-3">
      <div
        className={
          tone === 'accent'
            ? 'flex h-9 w-9 items-center justify-center rounded-md bg-accent/15 text-accent'
            : tone === 'success'
            ? 'flex h-9 w-9 items-center justify-center rounded-md bg-success-subtle text-success'
            : 'flex h-9 w-9 items-center justify-center rounded-md bg-bg-muted text-fg-muted'
        }
      >
        <Icon icon={icon} className="text-lg" />
      </div>
      <div className="flex flex-col leading-tight">
        <span className="text-[10px] font-mono uppercase tracking-widest text-fg-subtle">
          {label}
        </span>
        <span className="font-display text-xl font-semibold tabular-nums">{value}</span>
      </div>
    </div>
  );
}
