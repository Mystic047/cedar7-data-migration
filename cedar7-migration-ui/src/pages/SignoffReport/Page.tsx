import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { signoffApi } from '@/api/signoff';
import { extractApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatusPill } from '@/components/ui/StatusPill';
import { Skeleton } from '@/components/ui/Skeleton';

export function SignoffReportPage() {
  const { id: projectId = '' } = useParams();
  const qc = useQueryClient();
  const [approver, setApprover] = useState('');
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED' | 'CONDITIONAL'>('APPROVED');
  const [comments, setComments] = useState('');

  const reportQ = useQuery({
    queryKey: ['signoff', projectId, 'report'],
    queryFn: () => signoffApi.getReport(projectId),
  });

  const signMut = useMutation({
    mutationFn: () => signoffApi.sign(projectId, { approver, decision, comments: comments.trim() || undefined }),
    onError: (e) => toast.error(extractApiError(e)),
    onSuccess: () => {
      toast.success(`Signed off as ${decision}`);
      setApprover('');
      setComments('');
      qc.invalidateQueries({ queryKey: ['signoff', projectId, 'report'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });

  if (reportQ.isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (reportQ.error || !reportQ.data) {
    return (
      <div className="rounded-md border border-danger/30 bg-danger-subtle px-4 py-3 text-sm text-danger">
        {extractApiError(reportQ.error)}
      </div>
    );
  }

  const r = reportQ.data;

  return (
    <div className="flex flex-col gap-6 print:gap-3">
      <section className="rounded-lg border border-border bg-bg-elevated p-6 shadow-elevation-1 print:border-none print:shadow-none">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-accent-subtle text-accent ring-1 ring-accent/30">
              <Icon icon="mdi:file-document-check-outline" className="text-2xl" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">{r.projectName}</h2>
              <p className="text-xs text-fg-muted">
                Migration report generated {new Date(r.generatedAt).toLocaleString()} · Project
                status <span className="font-mono">{r.status}</span>
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            leftIcon="mdi:printer-outline"
            onClick={() => window.print()}
            className="print:hidden"
          >
            Print / Export PDF
          </Button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Entities" value={r.summary.entityCount} />
          <Stat label="Mappings" value={r.summary.mappingCount} />
          <Stat label="Jobs" value={r.summary.jobCount} />
          <Stat label="Rows migrated" value={r.summary.totalMigrated} tone="success" />
          <Stat label="Errors" value={r.summary.totalErrors} tone={r.summary.totalErrors > 0 ? 'danger' : 'neutral'} />
          <Stat
            label="Recon mismatch"
            value={r.summary.reconciliationMismatches}
            tone={r.summary.reconciliationMismatches > 0 ? 'warning' : 'success'}
          />
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Entities &amp; mappings</CardTitle>
          <span className="text-xs text-fg-subtle">{r.entities.length} configured</span>
        </CardHeader>
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-bg-subtle text-left text-[10px] font-semibold uppercase tracking-wide text-fg-subtle">
                <tr>
                  <th className="px-5 py-2.5">#</th>
                  <th className="px-3 py-2.5">Entity</th>
                  <th className="px-3 py-2.5">Source → Target</th>
                  <th className="px-3 py-2.5 text-right">Mappings</th>
                  <th className="px-3 py-2.5">Enabled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {r.entities.map((e) => (
                  <tr key={e.id}>
                    <td className="px-5 py-2 font-mono tabular-nums text-fg-subtle">{e.sequenceNo}</td>
                    <td className="px-3 py-2 font-medium text-fg">{e.entityName}</td>
                    <td className="px-3 py-2 font-mono text-xs text-fg-muted">
                      {e.sourceObject} → {e.targetObject}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-fg">
                      {e.mappingCount}
                    </td>
                    <td className="px-3 py-2">
                      <StatusPill tone={e.enabled ? 'success' : 'neutral'}>
                        {e.enabled ? 'yes' : 'no'}
                      </StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Migration jobs</CardTitle>
          <span className="text-xs text-fg-subtle">{r.jobs.length} recorded</span>
        </CardHeader>
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-bg-subtle text-left text-[10px] font-semibold uppercase tracking-wide text-fg-subtle">
                <tr>
                  <th className="px-5 py-2.5">Job</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Started</th>
                  <th className="px-3 py-2.5 text-right">Migrated</th>
                  <th className="px-3 py-2.5 text-right">Failed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {r.jobs.map((j) => (
                  <tr key={j.id}>
                    <td className="px-5 py-2 font-mono text-xs text-fg-subtle">{j.id.slice(0, 8)}</td>
                    <td className="px-3 py-2">{j.runType}</td>
                    <td className="px-3 py-2">
                      <StatusPill
                        tone={
                          j.status === 'COMPLETED'
                            ? 'success'
                            : j.status === 'FAILED'
                            ? 'danger'
                            : 'neutral'
                        }
                      >
                        {j.status}
                      </StatusPill>
                    </td>
                    <td className="px-3 py-2 text-xs text-fg-muted">
                      {j.startedAt ? new Date(j.startedAt).toLocaleString() : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-success">
                      {j.migrated}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-danger">
                      {j.failed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {r.reconciliation.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Final reconciliation</CardTitle>
          </CardHeader>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-bg-subtle text-left text-[10px] font-semibold uppercase tracking-wide text-fg-subtle">
                  <tr>
                    <th className="px-5 py-2.5">Entity</th>
                    <th className="px-3 py-2.5 text-right">Source</th>
                    <th className="px-3 py-2.5 text-right">Target</th>
                    <th className="px-3 py-2.5 text-right">Mismatch</th>
                    <th className="px-3 py-2.5">Checksum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {r.reconciliation.map((row) => (
                    <tr key={row.entityName}>
                      <td className="px-5 py-2 font-medium text-fg">{row.entityName}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{row.sourceCount}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{row.targetCount}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {row.mismatchCount}
                      </td>
                      <td className="px-3 py-2">
                        <StatusPill
                          tone={
                            row.checksumStatus === 'MATCH'
                              ? 'success'
                              : row.checksumStatus === 'MISMATCH'
                              ? 'danger'
                              : 'warning'
                          }
                        >
                          {row.checksumStatus}
                        </StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}

      {r.signoffs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Approvals</CardTitle>
          </CardHeader>
          <CardBody>
            <ul className="divide-y divide-border-subtle">
              {r.signoffs.map((s) => (
                <li key={s.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <Icon icon="mdi:signature-freehand" className="mt-0.5 text-lg text-accent" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-fg">{s.approver}</span>
                      <StatusPill
                        tone={
                          s.decision === 'APPROVED'
                            ? 'success'
                            : s.decision === 'REJECTED'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {s.decision}
                      </StatusPill>
                      <span className="text-xs text-fg-subtle">
                        {new Date(s.signedAt).toLocaleString()}
                      </span>
                    </div>
                    {s.comments && <p className="text-sm text-fg-muted">{s.comments}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Record signoff</CardTitle>
        </CardHeader>
        <CardBody className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-fg-subtle">
                Approver
              </span>
              <input
                value={approver}
                onChange={(e) => setApprover(e.target.value)}
                placeholder="name or email"
                className="h-9 rounded-md border border-border bg-bg px-3 text-sm focus:border-accent focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-fg-subtle">
                Decision
              </span>
              <select
                value={decision}
                onChange={(e) => setDecision(e.target.value as typeof decision)}
                className="h-9 rounded-md border border-border bg-bg px-2 text-sm focus:border-accent focus:outline-none"
              >
                <option value="APPROVED">Approved</option>
                <option value="CONDITIONAL">Conditional</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-fg-subtle">
              Comments
            </span>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={3}
              className="resize-y rounded-md border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none"
            />
          </label>
          <div className="flex justify-end">
            <Button
              variant="primary"
              leftIcon={signMut.isPending ? undefined : 'mdi:check-bold'}
              loading={signMut.isPending}
              disabled={!approver.trim()}
              onClick={() => signMut.mutate()}
            >
              Submit signoff
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function Stat({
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
      <div className={`mt-1 text-xl font-semibold tabular-nums ${color}`}>{value}</div>
    </div>
  );
}
