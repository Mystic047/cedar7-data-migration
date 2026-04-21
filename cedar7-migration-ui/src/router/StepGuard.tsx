import { Navigate, useParams } from 'react-router-dom';
import { type ReactNode } from 'react';
import { useProjectProgress, type StepKey } from '@/hooks/useProjectProgress';

interface Props {
  step: StepKey;
  children: ReactNode;
}

/**
 * Wraps a pipeline step route. If the user deep-links to a step whose upstream
 * requirements are not met, this guard redirects them to the first incomplete
 * upstream step instead of rendering a broken page.
 *
 * Gating is conservative — see {@link useProjectProgress}. Steps whose
 * completion we cannot cheaply determine are NEVER blocked; this avoids
 * false positives while the backend progress surface is still being built.
 *
 * While the required data is still loading we render `children` rather than a
 * loading spinner. Each downstream page already shows its own skeletons, and
 * briefly rendering then redirecting looks worse than the opposite.
 */
export function StepGuard({ step, children }: Props) {
  const { id } = useParams();
  const { isLoading, redirectFor } = useProjectProgress(id);

  if (!id || isLoading) return <>{children}</>;

  const target = redirectFor(step);
  if (target) {
    return <Navigate to={`/projects/${id}/${target}`} replace />;
  }
  return <>{children}</>;
}
