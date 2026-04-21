import { cn } from '@/lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse-dot rounded-md bg-bg-muted',
        className,
      )}
    />
  );
}
