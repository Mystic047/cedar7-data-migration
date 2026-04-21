import { Icon } from '@iconify/react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  icon?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon = 'mdi:inbox-outline', title, description, action, className }: Props) {
  return (
    <div
      className={cn(
        'relative flex min-h-[280px] flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-bg-subtle px-6 py-12 text-center',
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" />
      <div className="relative flex flex-col items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-bg-elevated text-fg-muted shadow-elevation-1 ring-1 ring-border">
          <Icon icon={icon} className="text-2xl" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-fg">{title}</p>
          {description && <p className="max-w-md text-xs text-fg-muted">{description}</p>}
        </div>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
