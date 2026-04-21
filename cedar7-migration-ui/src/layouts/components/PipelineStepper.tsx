import { NavLink, useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { cn } from '@/lib/cn';
import type { StepProgress, StepKey } from '@/hooks/useProjectProgress';

/**
 * The 9-step CMMS migration pipeline. Mirrors backend sprint order.
 * Visual state is:
 *   - `done` — either derived from real `progress` (preferred) or, as a
 *     fallback, by position relative to `activeKey`.
 *   - `current` — the step matching `activeKey`.
 *   - `upcoming` — everything else.
 */
export interface PipelineStep {
  key: StepKey;
  label: string;
  icon: string;
  path: string; // relative to /projects/:id
  /** Short description used as the sub-label. */
  hint: string;
  /** true if backend API exists and the page is implemented. */
  ready: boolean;
}

export const PIPELINE_STEPS: PipelineStep[] = [
  { key: 'connections', label: 'Connections', icon: 'mdi:link-variant', path: 'connections', hint: 'Source & target', ready: true },
  { key: 'discovery', label: 'Discover', icon: 'mdi:database-search-outline', path: 'discovery', hint: 'Scan schema', ready: true },
  { key: 'mapping', label: 'Mapping', icon: 'mdi:swap-horizontal-variant', path: 'mapping', hint: 'Field rules', ready: true },
  { key: 'precheck', label: 'Precheck', icon: 'mdi:shield-check-outline', path: 'precheck', hint: 'Validate config', ready: true },
  { key: 'dry-run', label: 'Dry Run', icon: 'mdi:play-circle-outline', path: 'dry-run', hint: 'Sample preview', ready: true },
  { key: 'execute', label: 'Execute', icon: 'mdi:rocket-launch-outline', path: 'execute', hint: 'Full migration', ready: true },
  { key: 'reconciliation', label: 'Reconcile', icon: 'mdi:scale-balance', path: 'reconciliation', hint: 'Verify totals', ready: true },
  { key: 'cutover', label: 'Cutover', icon: 'mdi:sync', path: 'cutover', hint: 'Delta & switch', ready: true },
  { key: 'signoff', label: 'Sign-off', icon: 'mdi:file-document-check-outline', path: 'signoff', hint: 'Final report', ready: true },
];

interface Props {
  activeKey: string | null;
  /** Optional real-progress map from `useProjectProgress`. When present, takes
   *  precedence over position-based `done` derivation. */
  progress?: StepProgress;
}

export function PipelineStepper({ activeKey, progress }: Props) {
  const { id = '' } = useParams();
  const activeIndex = PIPELINE_STEPS.findIndex((s) => s.key === activeKey);

  return (
    <nav className="flex flex-col gap-0.5 px-2">
      <div className="flex items-center justify-between px-3 pb-2 pt-1">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-fg-subtle">
          Pipeline
        </span>
        <span className="text-[10px] tabular-nums text-fg-subtle">
          {Math.max(activeIndex + 1, 1)} / {PIPELINE_STEPS.length}
        </span>
      </div>

      <ol className="relative flex flex-col">
        {PIPELINE_STEPS.map((step, i) => {
          const realState = progress?.[step.key];
          const isCurrent = i === activeIndex;
          // Prefer real progress when available; else fall back to position.
          const state: 'done' | 'current' | 'upcoming' = isCurrent
            ? 'current'
            : realState === 'done'
              ? 'done'
              : realState
                ? 'upcoming' // known incomplete/unknown — show as upcoming
                : activeIndex !== -1 && i < activeIndex
                  ? 'done'
                  : 'upcoming';
          const isLast = i === PIPELINE_STEPS.length - 1;

          return (
            <li key={step.key} className="relative">
              {/* Connector line */}
              {!isLast && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute left-[22px] top-[34px] h-[calc(100%-14px)] w-px',
                    state === 'done' ? 'bg-accent/60' : 'bg-border-subtle',
                  )}
                />
              )}

              <NavLink
                to={`/projects/${id}/${step.path}`}
                end
                className={({ isActive }) =>
                  cn(
                    'group relative flex items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors',
                    isActive || state === 'current'
                      ? 'bg-bg-muted text-fg'
                      : 'text-fg-muted hover:bg-bg-muted/60 hover:text-fg',
                    !step.ready && 'opacity-60',
                  )
                }
              >
                <span
                  className={cn(
                    'relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold',
                    state === 'done' &&
                      'border-accent bg-accent text-accent-fg',
                    state === 'current' &&
                      'border-accent bg-bg-elevated text-accent shadow-focus-accent',
                    state === 'upcoming' &&
                      'border-border-strong bg-bg-elevated text-fg-subtle',
                  )}
                >
                  {state === 'done' ? <Icon icon="mdi:check" className="text-sm" /> : i + 1}
                </span>
                <span className="flex flex-1 flex-col leading-tight">
                  <span className="flex items-center gap-1.5 font-medium">
                    {step.label}
                    {!step.ready && (
                      <span className="rounded bg-bg-muted px-1 text-[9px] font-mono uppercase text-fg-subtle">
                        soon
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] text-fg-subtle">{step.hint}</span>
                </span>
              </NavLink>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
