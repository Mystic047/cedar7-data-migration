import { useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { precheckApi, type PrecheckItem, type PrecheckReport } from '@/api/precheck';
import { extractApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';

const SEVERITY_ICON: Record<PrecheckItem['severity'], string> = {
  ok: 'mdi:check-circle',
  warning: 'mdi:alert',
  error: 'mdi:close-circle',
};

const SEVERITY_TONE: Record<PrecheckItem['severity'], 'success' | 'warning' | 'danger'> = {
  ok: 'success',
  warning: 'warning',
  error: 'danger',
};

const STATUS_TONE: Record<PrecheckReport['status'], 'success' | 'warning' | 'danger'> = {
  passed: 'success',
  warning: 'warning',
  failed: 'danger',
};

export function RunPrecheckPage() {
  const { id: projectId = '' } = useParams();
  const runMut = useMutation({
    mutationFn: () => precheckApi.run(projectId),
    onError: (e) => toast.error(extractApiError(e)),
    onSuccess: (r) => {
      if (r.status === 'passed') toast.success('All precheck gates passed');
      else if (r.status === 'warning') toast.warning(`${r.summary.warnings} warning(s)`);
      else toast.error(`${r.summary.errors} blocking error(s)`);
    },
  });

  const report = runMut.data;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-lg border border-border bg-bg-elevated p-6 shadow-elevation-1">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-accent-subtle text-accent ring-1 ring-accent/30">
              <Icon icon="mdi:shield-check-outline" className="text-2xl" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">Pre-migration checks</h2>
              <p className="max-w-lg text-sm text-fg-muted">
                Validates connectivity, mapping completeness, and entity ordering before you move
                to a dry run. Nothing here writes to the target.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {report && (
              <StatusPill tone={STATUS_TONE[report.status]} withDot>
                {report.status.toUpperCase()}
              </StatusPill>
            )}
            <Button
              variant="primary"
              leftIcon={runMut.isPending ? undefined : 'mdi:play'}
              loading={runMut.isPending}
              onClick={() => runMut.mutate()}
            >
              {runMut.isPending ? 'Running…' : report ? 'Re-run' : 'Run precheck'}
            </Button>
          </div>
        </div>

        {report && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryStat label="Total" value={report.summary.total} tone="neutral" />
            <SummaryStat label="Passed" value={report.summary.passed} tone="success" />
            <SummaryStat label="Warnings" value={report.summary.warnings} tone="warning" />
            <SummaryStat label="Errors" value={report.summary.errors} tone="danger" />
          </div>
        )}
      </section>

      {runMut.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : !report ? (
        <EmptyState
          icon="mdi:shield-search-outline"
          title="Precheck not run yet"
          description="Run the pre-migration checks to verify your project is ready for dry run."
        />
      ) : (
        <CheckList checks={report.checks} />
      )}
    </div>
  );
}

function SummaryStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'neutral' | 'success' | 'warning' | 'danger';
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

function CheckList({ checks }: { checks: PrecheckItem[] }) {
  const grouped = groupBy(checks, (c) => c.category);
  return (
    <div className="flex flex-col gap-4">
      {Object.entries(grouped).map(([category, items]) => (
        <Card key={category}>
          <CardHeader>
            <CardTitle>{category}</CardTitle>
            <span className="text-xs text-fg-subtle">
              {items.length} check{items.length === 1 ? '' : 's'}
            </span>
          </CardHeader>
          <CardBody className="p-0">
            <ul className="divide-y divide-border-subtle">
              {items.map((c) => {
                const iconColor =
                  c.severity === 'ok'
                    ? 'text-success'
                    : c.severity === 'warning'
                    ? 'text-warning'
                    : 'text-danger';
                return (
                  <li key={c.id} className="flex items-start gap-3 px-5 py-3">
                    <Icon icon={SEVERITY_ICON[c.severity]} className={`mt-0.5 text-lg ${iconColor}`} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-fg">{c.label}</span>
                        <StatusPill tone={SEVERITY_TONE[c.severity]}>{c.severity}</StatusPill>
                      </div>
                      <p className="text-sm text-fg-muted">{c.message}</p>
                      {c.detail && <p className="font-mono text-xs text-fg-subtle">{c.detail}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}

function groupBy<T, K extends string>(arr: T[], fn: (t: T) => K): Record<K, T[]> {
  const out = {} as Record<K, T[]>;
  for (const x of arr) {
    const k = fn(x);
    if (!out[k]) out[k] = [];
    out[k].push(x);
  }
  return out;
}
