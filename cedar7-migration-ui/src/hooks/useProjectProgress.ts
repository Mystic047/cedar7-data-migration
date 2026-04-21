import { useQuery } from '@tanstack/react-query';
import { projectsApi } from '@/api/projects';
import { entitiesApi } from '@/api/entities';
import { executionApi } from '@/api/execution';

/**
 * Canonical step keys, mirroring the path segments under `/projects/:id/`.
 * Keep in sync with `PIPELINE_STEPS` in `PipelineStepper.tsx`.
 */
export const PIPELINE_STEP_KEYS = [
  'connections',
  'discovery',
  'mapping',
  'precheck',
  'dry-run',
  'execute',
  'reconciliation',
  'cutover',
  'signoff',
] as const;

export type StepKey = (typeof PIPELINE_STEP_KEYS)[number];

/**
 * Per-step completion state.
 * - `done`: we have a positive signal the step was successfully completed.
 * - `incomplete`: we know the step has NOT been completed (gates downstream steps).
 * - `unknown`: we do not have a cheap signal to determine completion; treated
 *   as non-blocking by {@link useProjectProgress.canAccess}.
 */
export type StepState = 'done' | 'incomplete' | 'unknown';

export type StepProgress = Partial<Record<StepKey, StepState>>;

export interface ProjectProgress {
  /** Per-step state. Steps without cheap signals are omitted (treated `unknown`). */
  progress: StepProgress;
  isLoading: boolean;
  /** First step in pipeline order whose state is not `done`. Null if all done/unknown. */
  firstIncompleteStep: StepKey | null;
  /**
   * Returns true if the user is allowed to land on the given step. Gating is
   * intentionally conservative — we only block when an upstream step is known
   * to be `incomplete`, never on `unknown`. This avoids false blocks while
   * backend progress signals are being rolled out step-by-step.
   */
  canAccess: (step: StepKey) => boolean;
  /** Suggested redirect target when a step is blocked. */
  redirectFor: (step: StepKey) => StepKey | null;
}

/**
 * Derives per-step progress from existing queries (project, entities, jobs).
 * Used by both the sidebar stepper (visual ✓ marks) and the `StepGuard` route
 * wrapper (deep-link protection).
 *
 * Design notes:
 * - No new backend endpoint required; all signals come from queries already
 *   on every project page, so there is no extra network cost.
 * - Precheck/dry-run/reconcile/cutover/signoff are marked `unknown` until
 *   dedicated progress fields exist on the backend. They are never blocked.
 * - A job with status `COMPLETED` and non-DRY_RUN run type is what marks
 *   `execute` as done. Failed or dry-run jobs alone do not count.
 */
export function useProjectProgress(projectId: string | undefined): ProjectProgress {
  const enabled = Boolean(projectId);

  const projectQ = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => projectsApi.get(projectId!),
    enabled,
    staleTime: 60_000,
  });

  const entitiesQ = useQuery({
    queryKey: ['entities', projectId],
    queryFn: () => entitiesApi.list(projectId!),
    enabled,
    staleTime: 30_000,
  });

  const jobsQ = useQuery({
    queryKey: ['jobs', projectId],
    queryFn: () => executionApi.list(projectId!),
    enabled,
    staleTime: 15_000,
  });

  const progress: StepProgress = {};

  // connections: needs host + stored password on both sides
  if (projectQ.data) {
    const p = projectQ.data;
    const connectionsDone =
      !!p.sourceHost &&
      !!p.targetHost &&
      !!p.sourceDatabase &&
      !!p.targetDatabase &&
      p.hasSourcePassword &&
      p.hasTargetPassword;
    progress.connections = connectionsDone ? 'done' : 'incomplete';
  }

  // discovery: at least one entity registered
  if (entitiesQ.data) {
    progress.discovery = entitiesQ.data.length > 0 ? 'done' : 'incomplete';
  }

  // mapping: cheap heuristic — if there are entities AND the project has ever
  // launched a job, mapping must have been configured. Otherwise unknown.
  if (entitiesQ.data && jobsQ.data) {
    if (jobsQ.data.length > 0) progress.mapping = 'done';
    else if (entitiesQ.data.length === 0) progress.mapping = 'incomplete';
    // else: unknown (entities exist but no job yet — mapping may or may not be set)
  }

  // execute: at least one non-DRY_RUN job finished successfully
  if (jobsQ.data) {
    const hasSuccess = jobsQ.data.some(
      (j) => j.status === 'COMPLETED' && j.runType !== 'DRY_RUN',
    );
    if (hasSuccess) progress.execute = 'done';
    else if (jobsQ.data.length === 0) progress.execute = 'incomplete';
  }

  const firstIncompleteStep: StepKey | null =
    PIPELINE_STEP_KEYS.find((k) => progress[k] === 'incomplete') ?? null;

  const canAccess = (step: StepKey): boolean => {
    const idx = PIPELINE_STEP_KEYS.indexOf(step);
    for (let i = 0; i < idx; i++) {
      const upstream = PIPELINE_STEP_KEYS[i];
      if (progress[upstream] === 'incomplete') return false;
    }
    return true;
  };

  const redirectFor = (step: StepKey): StepKey | null => {
    if (canAccess(step)) return null;
    // Redirect to the FIRST incomplete upstream step.
    const idx = PIPELINE_STEP_KEYS.indexOf(step);
    for (let i = 0; i < idx; i++) {
      const upstream = PIPELINE_STEP_KEYS[i];
      if (progress[upstream] === 'incomplete') return upstream;
    }
    return null;
  };

  return {
    progress,
    isLoading: projectQ.isLoading || entitiesQ.isLoading || jobsQ.isLoading,
    firstIncompleteStep,
    canAccess,
    redirectFor,
  };
}
