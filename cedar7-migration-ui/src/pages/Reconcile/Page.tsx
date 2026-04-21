import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { executionApi } from '@/api/execution';
import {
  reconciliationApi,
  type ReconciliationEntityRow,
  type ReconciliationReport,
} from '@/api/reconciliation';
import { extractApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';

const STATUS_TONE: Record<ReconciliationEntityRow['status'], 'success' | 'warning' | 'danger'> = {
  MATCH: 'success',
  MISMATCH: 'danger',
  SKIPPED: 'warning',
};

export function ReconcilePage() {
  const { id: projectId = '' } = useParams();

  const jobsQ = useQuery({
    queryKey: ['execution', projectId, 'jobs'],
    queryFn: () => executionApi.list(projectId),
  });

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const effectiveJobId = selectedJobId ?? jobsQ.data?.[0]?.id ?? null;

  const latestQ = useQuery({
    queryKey: ['reconciliation', effectiveJobId, 'latest'],
    queryFn: () => (effectiveJobId ? reconciliationApi.latest(effectiveJobId) : null),
    enabled: !!effectiveJobId,
  });

  const runMut = useMutation({
    mutationFn: () => {
      if (!effectiveJobId) throw new Error('No job selected');
      return reconciliationApi.run(projectId, effectiveJobId);
    },
    onError: (e) => toast.error(extractApiError(e)),
    onSuccess: (r) => {
      const { mismatch, skipped } = r.summary;
      if (mismatch > 0) toast.warning(`${mismatch} entity mismatch${mismatch === 1 ? '' : 'es'}`);
      else if (skipped > 0) toast.warning(`${skipped} entity skipped (errors)`);
      else toast.success('All entities reconciled');
      latestQ.refetch();
    },
  });

  const report: ReconciliationReport | null = runMut.data ?? latestQ.data ?? null;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-lg border border-border bg-bg-elevated p-6 shadow-elevation-1">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-accent-subtle text-accent ring-1 ring-accent/30">
              <Icon icon="mdi:scale-balance" className="text-2xl" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">Reconciliation</h2>
              <p className="max-w-lg text-sm text-fg-muted">
                Compares source and target row counts per entity for a completed job. Mismatches
                indicate rows that failed or were skipped during load.
              </p>
            </div>
          </div>
          <div className="flex items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-fg-subtle">
                Job
              </span>
              <select
                value={effectiveJobId ?? ''}
                onChange={(e) => setSelectedJobId(e.target.value || null)}
                className="h-9 w-56 rounded-md border border-border bg-bg px-2 text-sm focus:border-accent focus:outline-none"
              >
                {(jobsQ.data ?? []).map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.runType} · {j.id.slice(0, 8)} · {j.status}
                  </option>
                ))}
                {(!jobsQ.data || jobsQ.data.length === 0) && <option value="">No jobs</option>}
              </select>
            </label>
            <Button
              variant="primary"
              leftIcon={runMut.isPending ? undefined : 'mdi:refresh'}
              loading={runMut.isPending}
              disabled={!effectiveJobId}
              onClick={() => runMut.mutate()}
            >
              {runMut.isPending ? 'Reconciling…' : 'Reconcile now'}
            </Button>
          </div>
        </div>

        {report && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryStat label="Entities" value={report.summary.total} />
            <SummaryStat label="Match" value={report.summary.match} tone="success" />
            <SummaryStat label="Mismatch" value={report.summary.mismatch} tone="danger" />
            <SummaryStat label="Skipped" value={report.summary.skipped} tone="warning" />
          </div>
        )}
      </section>

      {runMut.isPending || latestQ.isLoading ? (
        <Skeleton className="h-64" />
      ) : !report || report.entities.length === 0 ? (
        <EmptyState
          icon="mdi:scale-unbalanced"
          title="No reconciliation data"
          description={
            effectiveJobId
              ? 'Run reconciliation to compare source and target counts for this job.'
              : 'Run a migration job first, then reconcile against it.'
          }
        />
      ) : (
        <ReconciliationTable rows={report.entities} />
      )}
    </div>
  );
}

function SummaryStat({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  tone?: 'neutral' | 'success' | 'warning' | 'danger';
}) {
  const color =
    tone === 'success'
      ? 'text-success'
      : tone === 'warning'
      ? 'text-warning'
      : tone === 'danger'
      ? 'text-danger'
      : 'text-fg';
  return (
    <div className="rounded-md border border-border bg-bg p-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-fg-subtle">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
    </div>
  );
}

function ReconciliationTable({ rows }: { rows: ReconciliationEntityRow[] }) {
  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const order = { MISMATCH: 0, SKIPPED: 1, MATCH: 2 } as const;
        return order[a.status] - order[b.status];
      }),
    [rows],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Per-entity reconciliation</CardTitle>
        <span className="text-xs text-fg-subtle">{rows.length} entit{rows.length === 1 ? 'y' : 'ies'}</span>
      </CardHeader>
      <CardBody className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-bg-subtle text-left text-[10px] font-semibold uppercase tracking-wide text-fg-subtle">
              <tr>
                <th className="px-5 py-2.5">Entity</th>
                <th className="px-3 py-2.5">Source → Target</th>
                <th className="px-3 py-2.5 text-right">Source</th>
                <th className="px-3 py-2.5 text-right">Target</th>
                <th className="px-3 py-2.5 text-right">Δ</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {sorted.map((r) => {
                const delta = (r.targetCount ?? 0) - (r.sourceCount ?? 0);
                const deltaColor =
                  delta === 0 ? 'text-fg-subtle' : delta < 0 ? 'text-danger' : 'text-warning';
                return (
                  <tr key={r.entityName}>
                    <td className="px-5 py-2.5 font-medium text-fg">{r.entityName}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-fg-muted">
                      {r.sourceObject} → {r.targetObject}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-fg">
                      {r.sourceCount ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-fg">
                      {r.targetCount ?? '—'}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${deltaColor}`}>
                      {delta > 0 ? `+${delta}` : delta}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusPill tone={STATUS_TONE[r.status]}>{r.status}</StatusPill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardBody>
    </Card>
  );
}
