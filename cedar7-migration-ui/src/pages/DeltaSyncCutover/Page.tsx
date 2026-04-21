import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { cutoverApi, type CutoverChecklistItem } from '@/api/cutover';
import { executionApi } from '@/api/execution';
import { extractApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusPill } from '@/components/ui/StatusPill';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';

const STATUS_TONE: Record<string, 'draft' | 'warning' | 'success' | 'danger'> = {
  PENDING: 'draft',
  IN_PROGRESS: 'warning',
  DONE: 'success',
  BLOCKED: 'danger',
};

export function DeltaSyncCutoverPage() {
  const { id: projectId = '' } = useParams();
  const qc = useQueryClient();
  const [approver, setApprover] = useState('');
  const [confirming, setConfirming] = useState(false);

  const checklistQ = useQuery({
    queryKey: ['cutover', projectId, 'checklist'],
    queryFn: () => cutoverApi.getChecklist(projectId),
  });

  const updateMut = useMutation({
    mutationFn: (args: { stepCode: string; patch: Parameters<typeof cutoverApi.updateStep>[2] }) =>
      cutoverApi.updateStep(projectId, args.stepCode, args.patch),
    onError: (e) => toast.error(extractApiError(e)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cutover', projectId, 'checklist'] }),
  });

  const startDeltaMut = useMutation({
    mutationFn: () => executionApi.start(projectId, 'DELTA'),
    onError: (e) => toast.error(extractApiError(e)),
    onSuccess: () => toast.success('Delta sync started'),
  });

  const commitMut = useMutation({
    mutationFn: () => cutoverApi.commit(projectId, approver),
    onError: (e) => toast.error(extractApiError(e)),
    onSuccess: () => {
      toast.success('Cutover committed — project marked COMPLETED');
      setConfirming(false);
      qc.invalidateQueries({ queryKey: ['cutover', projectId, 'checklist'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });

  const checklist = checklistQ.data ?? [];
  const allDone = checklist.length > 0 && checklist.every((s) => s.status === 'DONE');
  const doneCount = checklist.filter((s) => s.status === 'DONE').length;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-lg border border-border bg-bg-elevated p-6 shadow-elevation-1">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-accent-subtle text-accent ring-1 ring-accent/30">
              <Icon icon="mdi:sync" className="text-2xl" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">Delta sync & cutover</h2>
              <p className="max-w-lg text-sm text-fg-muted">
                Run incremental syncs to catch up the target, tick through the cutover checklist,
                and commit the switchover when ready.
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            leftIcon={startDeltaMut.isPending ? undefined : 'mdi:sync'}
            loading={startDeltaMut.isPending}
            onClick={() => startDeltaMut.mutate()}
          >
            Run delta sync
          </Button>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-bg-muted">
            <div
              className={cn('absolute inset-y-0 left-0 rounded-full bg-accent transition-all')}
              style={{ width: checklist.length ? `${(doneCount / checklist.length) * 100}%` : '0%' }}
            />
          </div>
          <span className="font-mono text-xs tabular-nums text-fg-muted">
            {doneCount} / {checklist.length}
          </span>
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Cutover checklist</CardTitle>
          {allDone && <StatusPill tone="success">ready to commit</StatusPill>}
        </CardHeader>
        <CardBody className="p-0">
          {checklistQ.isLoading ? (
            <div className="flex flex-col gap-2 p-5">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {checklist.map((item) => (
                <ChecklistRow
                  key={item.stepCode}
                  item={item}
                  onToggle={(nextStatus) =>
                    updateMut.mutate({
                      stepCode: item.stepCode,
                      patch: { status: nextStatus, completedBy: 'system' },
                    })
                  }
                  disabled={updateMut.isPending}
                />
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Commit cutover</CardTitle>
          <StatusPill tone={allDone ? 'accent' : 'draft'}>
            {allDone ? 'ready' : 'checklist incomplete'}
          </StatusPill>
        </CardHeader>
        <CardBody className="flex flex-col gap-4">
          <p className="text-sm text-fg-muted">
            Committing the cutover flips the project to <span className="font-mono">COMPLETED</span>{' '}
            and records a signoff. This is not reversible without administrator action.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-fg-subtle">
                Approver
              </span>
              <input
                value={approver}
                onChange={(e) => setApprover(e.target.value)}
                placeholder="e.g. jane.doe@acme.com"
                className="h-9 rounded-md border border-border bg-bg px-3 text-sm focus:border-accent focus:outline-none"
              />
            </label>
            {!confirming ? (
              <Button
                variant="primary"
                leftIcon="mdi:check-all"
                disabled={!allDone || !approver.trim()}
                onClick={() => setConfirming(true)}
              >
                Commit cutover
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  leftIcon={commitMut.isPending ? undefined : 'mdi:check-bold'}
                  loading={commitMut.isPending}
                  onClick={() => commitMut.mutate()}
                >
                  Yes, commit
                </Button>
              </div>
            )}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function ChecklistRow({
  item,
  onToggle,
  disabled,
}: {
  item: CutoverChecklistItem;
  onToggle: (next: string) => void;
  disabled: boolean;
}) {
  const isDone = item.status === 'DONE';
  return (
    <li className="flex items-start gap-3 px-5 py-3">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onToggle(isDone ? 'PENDING' : 'DONE')}
        className={cn(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-all',
          isDone
            ? 'border-success bg-success text-white'
            : 'border-border-strong hover:border-accent',
          disabled && 'cursor-not-allowed opacity-50',
        )}
        title={isDone ? 'Mark pending' : 'Mark done'}
      >
        {isDone && <Icon icon="mdi:check" className="text-xs" />}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'text-sm font-medium',
              isDone ? 'text-fg-subtle line-through' : 'text-fg',
            )}
          >
            {item.stepLabel}
          </span>
          <StatusPill tone={STATUS_TONE[item.status] ?? 'draft'}>{item.status}</StatusPill>
        </div>
        {item.completedAt && (
          <span className="text-xs text-fg-subtle">
            Completed {new Date(item.completedAt).toLocaleString()}
            {item.completedBy ? ` by ${item.completedBy}` : ''}
          </span>
        )}
      </div>
    </li>
  );
}
