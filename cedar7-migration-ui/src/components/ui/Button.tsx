import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Icon } from '@iconify/react';
import { cn } from '@/lib/cn';

const button = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-all focus-visible:outline-none focus-visible:shadow-focus-accent disabled:pointer-events-none disabled:opacity-50 select-none',
  {
    variants: {
      variant: {
        primary:
          'bg-accent text-accent-fg hover:bg-accent-hover active:scale-[0.98] shadow-elevation-1 border border-accent/20',
        secondary:
          'bg-bg-subtle text-fg border border-border-strong hover:bg-bg-muted hover:border-fg-subtle active:scale-[0.98] shadow-elevation-1',
        ghost: 'text-fg-muted hover:bg-bg-muted hover:text-fg',
        danger:
          'bg-danger text-white hover:brightness-110 active:scale-[0.98] shadow-elevation-1 border border-danger/30',
        'danger-ghost':
          'text-fg-muted border border-transparent hover:bg-danger-subtle hover:text-danger hover:border-danger/30',
        link: 'text-accent hover:underline underline-offset-4 h-auto p-0',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-4 text-sm',
        lg: 'h-11 px-6 text-sm',
        icon: 'h-9 w-9',
        'icon-sm': 'h-7 w-7 text-sm',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof button> {
  leftIcon?: string;
  rightIcon?: string;
  loading?: boolean;
  children?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, leftIcon, rightIcon, loading, disabled, children, ...rest }, ref) => {
    const showLeft = loading ? 'mdi:loading' : leftIcon;
    return (
      <button
        ref={ref}
        className={cn(button({ variant, size }), className)}
        disabled={disabled || loading}
        {...rest}
      >
        {showLeft && (
          <Icon
            icon={showLeft}
            className={cn('text-[1.1em]', loading && 'animate-spin')}
          />
        )}
        {children}
        {rightIcon && !loading && <Icon icon={rightIcon} className="text-[1.1em]" />}
      </button>
    );
  },
);
Button.displayName = 'Button';
