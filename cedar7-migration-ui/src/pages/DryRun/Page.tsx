import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { dryRunApi, type DryRunEntityPreview } from '@/api/dry-run';
import { extractApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';

export function DryRunPage() {
  const { id: projectId = '' } = useParams();
  const [sampleSize, setSampleSize] = useState(5);

  const runMut = useMutation({
    mutationFn: () => dryRunApi.run(projectId, { sampleSize }),
    onError: (e) => toast.error(extractApiError(e)),
    onSuccess: (r) => toast.success(`Transformed ${r.summary.totalRows} sample rows`),
  });

  const report = runMut.data;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-lg border border-border bg-bg-elevated p-6 shadow-elevation-1">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-accent-subtle text-accent ring-1 ring-accent/30">
              <Icon icon="mdi:play-circle-outline" className="text-2xl" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">Dry run preview</h2>
              <p className="max-w-lg text-sm text-fg-muted">
                Samples rows from each source table and applies every mapping transform. No writes
                are performed against the target.
              </p>
            </div>
          </div>
          <div className="flex items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-fg-subtle">
                Sample size
              </span>
              <input
                type="number"
                min={1}
                max={50}
                value={sampleSize}
                onChange={(e) => setSampleSize(Math.max(1, Math.min(50, +e.target.value || 1)))}
                className="h-9 w-24 rounded-md border border-border bg-bg px-2 text-right text-sm tabular-nums focus:border-accent focus:outline-none"
              />
            </label>
            <Button
              variant="primary"
              leftIcon={runMut.isPending ? undefined : 'mdi:flash'}
              loading={runMut.isPending}
              onClick={() => runMut.mutate()}
            >
              {runMut.isPending ? 'Running…' : 'Run dry run'}
            </Button>
          </div>
        </div>

        {report && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryStat label="Entities" value={report.summary.entities} />
            <SummaryStat label="Rows previewed" value={report.summary.totalRows} />
            <SummaryStat
              label="Warnings"
              value={report.summary.totalWarnings}
              tone={report.summary.totalWarnings > 0 ? 'warning' : 'neutral'}
            />
            <SummaryStat
              label="Failed"
              value={report.summary.failed}
              tone={report.summary.failed > 0 ? 'danger' : 'neutral'}
            />
          </div>
        )}
      </section>

      {runMut.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : !report ? (
        <EmptyState
          icon="mdi:flask-outline"
          title="Dry run not started"
          description="Run the preview to see how source data will look after mapping transforms."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {report.entities.map((e) => (
            <EntityPreviewCard key={e.entityId} entity={e} />
          ))}
        </div>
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

function EntityPreviewCard({ entity }: { entity: DryRunEntityPreview }) {
  const cols = entity.rows[0] ? Object.keys(entity.rows[0].transformed) : [];
  const warningCount = entity.rows.reduce((a, r) => a + r.warnings.length, 0);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col">
          <CardTitle>{entity.entityName}</CardTitle>
          <span className="mt-0.5 font-mono text-xs text-fg-subtle">
            {entity.sourceObject} → {entity.targetObject}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {entity.error ? (
            <StatusPill tone="danger">error</StatusPill>
          ) : warningCount > 0 ? (
            <StatusPill tone="warning">{warningCount} warnings</StatusPill>
          ) : (
            <StatusPill tone="success">clean</StatusPill>
          )}
          <span className="text-xs text-fg-subtle">
            {entity.sampleCount} row{entity.sampleCount === 1 ? '' : 's'} · {entity.mappingCount}{' '}
            mapping{entity.mappingCount === 1 ? '' : 's'}
          </span>
        </div>
      </CardHeader>
      <CardBody className="p-0">
        {entity.error ? (
          <div className="px-5 py-4 text-sm text-danger">{entity.error}</div>
        ) : entity.rows.length === 0 ? (
          <div className="px-5 py-4 text-sm text-fg-muted">No sample rows returned</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-bg-subtle text-left text-[10px] font-semibold uppercase tracking-wide text-fg-subtle">
                <tr>
                  {cols.map((c) => (
                    <th key={c} className="whitespace-nowrap px-3 py-2">
                      {c}
                    </th>
                  ))}
                  <th className="px-3 py-2">warnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {entity.rows.map((r, i) => (
                  <tr key={i} className="font-mono">
                    {cols.map((c) => (
                      <td key={c} className="whitespace-nowrap px-3 py-2 text-fg">
                        {formatCell(r.transformed[c])}
                      </td>
                    ))}
                    <td className="px-3 py-2">
                      {r.warnings.length === 0 ? (
                        <span className="text-fg-subtle">—</span>
                      ) : (
                        <span className="text-warning" title={r.warnings.join('\n')}>
                          {r.warnings.length}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function formatCell(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'string') return v.length > 64 ? v.slice(0, 61) + '…' : v;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
