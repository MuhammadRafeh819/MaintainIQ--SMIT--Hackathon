import { cn } from '../../lib/utils.js';

export function Skeleton({ className }) {
  return (
    <div className={cn('animate-pulse rounded-lg bg-border/60', className)} />
  );
}
