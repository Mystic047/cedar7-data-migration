import { Icon } from '@iconify/react';
import { useLocation, useMatch, useNavigate, useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { projectsApi } from '@/api/projects';
import { PIPELINE_STEPS } from './PipelineStepper';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

interface Crumb {
  label: string;
  to?: string;
}

export function Header() {
  const { username, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const projectMatch = useMatch('/projects/:id/*');

  const { data: project } = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectsApi.get(id!),
    enabled: Boolean(projectMatch && id),
    staleTime: 60_000,
  });

  const crumbs: Crumb[] = (() => {
    const parts = location.pathname.split('/').filter(Boolean);
    const result: Crumb[] = [];
    if (parts[0] === 'projects') {
      result.push({ label: 'Projects', to: '/projects' });
      if (parts[1] === 'new') {
        result.push({ label: 'New project' });
      } else if (parts[1]) {
        result.push({ label: project?.name ?? 'Project', to: `/projects/${parts[1]}/connections` });
        const stepPath = parts[2];
        if (stepPath) {
          const step = PIPELINE_STEPS.find((s) => s.path === stepPath);
          result.push({ label: step?.label ?? stepPath });
        } else if (parts[2] === 'edit') {
          result.push({ label: 'Edit' });
        }
      }
    }
    return result;
  })();

  const canGoBack = window.history.length > 1 && location.pathname !== '/projects';

  return (
    <header className="flex h-14 items-center justify-between gap-4 border-b border-border-subtle bg-bg-elevated/80 px-5 backdrop-blur-md">
      {/* Left: back + breadcrumbs */}
      <div className="flex items-center gap-2 min-w-0">
        {canGoBack && (
          <button
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="flex h-8 w-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-bg-muted hover:text-fg"
          >
            <Icon icon="mdi:arrow-left" className="text-lg" />
          </button>
        )}
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            return (
              <span key={i} className="flex items-center gap-1.5 min-w-0">
                {i > 0 && (
                  <Icon icon="mdi:chevron-right" className="shrink-0 text-fg-subtle" />
                )}
                {c.to && !last ? (
                  <Link
                    to={c.to}
                    className="truncate text-fg-muted transition-colors hover:text-fg"
                  >
                    {c.label}
                  </Link>
                ) : (
                  <span
                    className={cn(
                      'truncate',
                      last ? 'font-medium text-fg' : 'text-fg-muted',
                    )}
                  >
                    {c.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      {/* Right: theme, user */}
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          <Icon
            icon={theme === 'dark' ? 'mdi:weather-sunny' : 'mdi:weather-night'}
            className="text-lg"
          />
        </Button>

        <div className="mx-1 h-5 w-px bg-border-subtle" />

        <div className="flex items-center gap-2 rounded-md border border-border bg-bg-subtle px-2.5 py-1">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/20 text-[11px] font-semibold uppercase text-accent">
            {(username ?? '?').slice(0, 1)}
          </div>
          <span className="text-xs font-medium text-fg">{username ?? 'Anonymous'}</span>
        </div>
        <Button variant="ghost" size="sm" leftIcon="mdi:logout" onClick={logout}>
          Sign out
        </Button>
      </div>
    </header>
  );
}
