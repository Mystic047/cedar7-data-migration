import type { HTMLAttributes, ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const pill = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'bg-bg-muted text-fg-muted border-border',
        accent: 'bg-accent-subtle text-accent border-accent/30',
        success: 'bg-success-subtle text-success border-success/30',
        warning: 'bg-warning-subtle text-warning border-warning/30',
        danger: 'bg-danger-subtle text-danger border-danger/30',
        draft: 'bg-bg-muted text-fg-subtle border-border-subtle',
      },
      withDot: { true: '', false: '' },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

interface Props extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof pill> {
  children: ReactNode;
}

export function StatusPill({ tone, withDot, className, children, ...rest }: Props) {
  return (
    <span className={cn(pill({ tone }), className)} {...rest}>
      {withDot && (
        <span
          className={cn(
            'inline-block h-1.5 w-1.5 rounded-full',
            tone === 'accent' && 'bg-accent animate-pulse-dot',
            tone === 'success' && 'bg-success',
            tone === 'warning' && 'bg-warning',
            tone === 'danger' && 'bg-danger animate-pulse-dot',
            (!tone || tone === 'neutral' || tone === 'draft') && 'bg-fg-subtle',
          )}
        />
      )}
      {children}
    </span>
  );
}
