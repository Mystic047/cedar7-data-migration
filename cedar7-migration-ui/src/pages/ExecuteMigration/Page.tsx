import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  executionApi,
  type JobRunType,
  type JobStatus,
  type JobSummary,
} from '@/api/execution';
import { extractApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';

const STATUS_TONE: Record<JobStatus, 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'draft'> = {
  PENDING: 'draft',
  RUNNING: 'accent',
  PAUSED: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
  CANCELLED: 'neutral',
};

const RUN_TYPE_OPTIONS: Array<{ value: JobRunType; label: string; icon: string; hint: string }> = [
  { value: 'FULL', label: 'Full migration', icon: 'mdi:database-arrow-right', hint: 'Extract every row' },
  { value: 'DELTA', label: 'Delta sync', icon: 'mdi:sync', hint: 'Only changed rows' },
  { value: 'DRY_RUN', label: 'Dry run', icon: 'mdi:flask-outline', hint: 'No writes' },
];

export function ExecuteMigrationPage() {
  const { id: projectId = '' } = useParams();
  const qc = useQueryClient();
  const [runType, setRunType] = useState<JobRunType>('FULL');

  const jobsQ = useQuery({
    queryKey: ['execution', projectId, 'jobs'],
    queryFn: () => executionApi.list(projectId),
    refetchInterval: 5000,
  });

  const startMut = useMutation({
    mutationFn: () => executionApi.start(projectId, runType),
    onError: (e) => toast.error(extractApiError(e)),
    onSuccess: () => {
      toast.success(`${runType} job started`);
      qc.invalidateQueries({ queryKey: ['execution', projectId, 'jobs'] });
    },
  });

  const controlMut = useMutation({
    mutationFn: (args: { jobId: string; action: 'pause' | 'resume' | 'cancel' }) =>
      executionApi[args.action](args.jobId),
    onError: (e) => toast.error(extractApiError(e)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['execution', projectId, 'jobs'] }),
  });

  const jobs = jobsQ.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-lg border border-border bg-bg-elevated p-6 shadow-elevation-1">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-accent-subtle text-accent ring-1 ring-accent/30">
              <Icon icon="mdi:rocket-launch-outline" className="text-2xl" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">Launch migration job</h2>
              <p className="max-w-lg text-sm text-fg-muted">
                Enqueues extract/transform/validate/load work to the pipeline. Progress streams to
                this page via WebSocket once workers pick it up.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            leftIcon={startMut.isPending ? undefined : 'mdi:rocket-launch'}
            loading={startMut.isPending}
            onClick={() => startMut.mutate()}
          >
            {startMut.isPending ? 'Launching…' : 'Launch job'}
          </Button>
        </div>

        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          {RUN_TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRunType(opt.value)}
              className={cn(
                'flex items-start gap-3 rounded-md border px-4 py-3 text-left transition-all',
                runType === opt.value
                  ? 'border-accent bg-accent-subtle shadow-elevation-1'
                  : 'border-border bg-bg hover:border-fg-subtle hover:bg-bg-subtle',
              )}
            >
              <Icon
                icon={opt.icon}
                className={cn('mt-0.5 text-lg', runType === opt.value ? 'text-accent' : 'text-fg-muted')}
              />
              <div className="flex flex-col">
                <span className="text-sm font-medium text-fg">{opt.label}</span>
                <span className="text-xs text-fg-muted">{opt.hint}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Jobs</CardTitle>
          <span className="text-xs text-fg-subtle">
            {jobs.length} total · refreshing every 5s
          </span>
        </CardHeader>
        <CardBody className="p-0">
          {jobsQ.isLoading ? (
            <div className="flex flex-col gap-2 p-5">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              icon="mdi:clock-outline"
              title="No jobs yet"
              description="Launch your first job above to start migrating."
              className="m-5"
            />
          ) : (
            <ul className="divide-y divide-border-subtle">
              {jobs.map((j) => (
                <JobRow
                  key={j.id}
                  job={j}
                  onAction={(action) => controlMut.mutate({ jobId: j.id, action })}
                  pending={controlMut.isPending}
                />
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function JobRow({
  job,
  onAction,
  pending,
}: {
  job: JobSummary;
  onAction: (a: 'pause' | 'resume' | 'cancel') => void;
  pending: boolean;
}) {
  const pct = Math.round((job.totals.progress || 0) * 100);
  const terminal = ['COMPLETED', 'FAILED', 'CANCELLED'].includes(job.status);

  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-fg-subtle">{job.id.slice(0, 8)}</span>
            <StatusPill tone={STATUS_TONE[job.status]} withDot>
              {job.status}
            </StatusPill>
            <StatusPill tone="neutral">{job.runType}</StatusPill>
          </div>
          <span className="mt-1 text-xs text-fg-subtle">
            Started by {job.createdBy} · {new Date(job.createdAt).toLocaleString()}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!terminal && job.status !== 'PAUSED' && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon="mdi:pause"
              disabled={pending}
              onClick={() => onAction('pause')}
            >
              Pause
            </Button>
          )}
          {job.status === 'PAUSED' && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon="mdi:play"
              disabled={pending}
              onClick={() => onAction('resume')}
            >
              Resume
            </Button>
          )}
          {!terminal && (
            <Button
              variant="danger-ghost"
              size="sm"
              leftIcon="mdi:stop"
              disabled={pending}
              onClick={() => onAction('cancel')}
            >
              Cancel
            </Button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-bg-muted">
          <div
            className={cn(
              'absolute inset-y-0 left-0 rounded-full transition-all',
              job.status === 'FAILED'
                ? 'bg-danger'
                : job.status === 'COMPLETED'
                ? 'bg-success'
                : 'bg-accent',
            )}
            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
          />
        </div>
        <span className="w-12 text-right font-mono text-xs tabular-nums text-fg-muted">{pct}%</span>
      </div>
      <div className="grid grid-cols-2 gap-x-6 text-xs text-fg-muted sm:grid-cols-4">
        <span>
          Batches <span className="font-mono text-fg">{job.totals.batches}</span>
        </span>
        <span>
          Source rows <span className="font-mono text-fg">{job.totals.source}</span>
        </span>
        <span>
          Loaded <span className="font-mono text-success">{job.totals.success}</span>
        </span>
        <span>
          Failed <span className="font-mono text-danger">{job.totals.failed}</span>
        </span>
      </div>
    </li>
  );
}
