import { NavLink, useMatch, useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useQuery } from '@tanstack/react-query';
import { projectsApi } from '@/api/projects';
import { cn } from '@/lib/cn';
import { PipelineStepper, PIPELINE_STEPS } from './PipelineStepper';
import { useProjectProgress } from '@/hooks/useProjectProgress';

type NavItem = { to: string; icon: string; label: string };

const navItems: NavItem[] = [
  { to: '/projects', icon: 'mdi:folder-multiple-outline', label: 'Projects' },
];

export function Sidebar() {
  const { id } = useParams();
  const projectMatch = useMatch('/projects/:id/*');
  const isInsideProject = Boolean(projectMatch && id);

  // Figure out which pipeline step we're on (if any).
  const activeStepKey = (() => {
    if (!projectMatch) return null;
    const rest = projectMatch.params['*'] ?? '';
    const first = rest.split('/')[0];
    return PIPELINE_STEPS.find((s) => s.path === first)?.key ?? null;
  })();

  const { data: project } = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectsApi.get(id!),
    enabled: isInsideProject,
    staleTime: 60_000,
  });

  // Drives the ✓ marks in the pipeline stepper. Shares query cache with the
  // `StepGuard` wrapper, so no extra network cost.
  const { progress } = useProjectProgress(isInsideProject ? id : undefined);

  return (
    <aside className="flex w-[272px] shrink-0 flex-col border-r border-border-subtle bg-bg-subtle">
      {/* Brand */}
      <div className="flex h-14 items-center gap-2.5 border-b border-border-subtle px-5">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-accent-fg shadow-elevation-1">
          <Icon icon="mdi:database-sync-outline" className="text-lg" />
        </div>
        <div className="flex flex-col leading-tight">
          <span className="font-display text-sm font-semibold tracking-tight text-fg">
            Cedar7
          </span>
          <span className="text-[10px] font-mono uppercase tracking-widest text-fg-subtle">
            Migration
          </span>
        </div>
      </div>

      {/* Global nav */}
      <nav className="flex flex-col gap-0.5 px-2 py-3">
        <span className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-fg-subtle">
          Workspace
        </span>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-bg-muted text-fg'
                  : 'text-fg-muted hover:bg-bg-muted/60 hover:text-fg',
              )
            }
          >
            <Icon icon={item.icon} className="text-lg" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      {/* Project pipeline */}
      {isInsideProject && (
        <div className="flex flex-1 flex-col gap-2 border-t border-border-subtle pt-3">
          <div className="mx-3 mb-1 rounded-md border border-border-subtle bg-bg-elevated px-3 py-2">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-fg-subtle">
              <Icon icon="mdi:folder-outline" className="text-xs" />
              Project
            </div>
            <div className="mt-0.5 truncate text-sm font-semibold text-fg" title={project?.name}>
              {project?.name ?? 'Loading…'}
            </div>
            {project && (
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-fg-muted">
                <span className="rounded bg-bg-muted px-1.5 py-0.5 font-mono uppercase">
                  {project.sourceType}
                </span>
                <Icon icon="mdi:arrow-right" className="text-xs text-fg-subtle" />
                <span className="rounded bg-bg-muted px-1.5 py-0.5 font-mono uppercase">
                  {project.targetType}
                </span>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pb-4">
            <PipelineStepper activeKey={activeStepKey} progress={progress} />
          </div>
        </div>
      )}

      {!isInsideProject && <div className="flex-1" />}

      {/* Footer */}
      <div className="border-t border-border-subtle px-4 py-3 text-[10px] text-fg-subtle">
        <div className="flex items-center justify-between">
          <span className="font-mono uppercase tracking-widest">v0.1.0</span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-success animate-pulse-dot" />
            <span>connected</span>
          </span>
        </div>
      </div>
    </aside>
  );
}
