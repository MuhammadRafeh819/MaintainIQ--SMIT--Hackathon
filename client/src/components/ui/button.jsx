import { cva } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/utils.js';

const buttonVariants = cva(
  'relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-lg text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:pointer-events-none disabled:opacity-60',
  {
    variants: {
      variant: {
        primary: 'bg-brand-700 text-white hover:bg-brand-800',
        outline: 'border border-border bg-card hover:border-brand-700',
        ghost: 'text-muted hover:bg-surface hover:text-ink',
        danger: 'bg-danger text-white hover:brightness-110',
        navy: 'bg-navy-900 text-white hover:bg-navy-800',
      },
      size: {
        default: 'px-4 py-2.5',
        sm: 'px-3 py-1.5 text-xs',
        lg: 'px-5 py-3',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  },
);

// Button to progress: while `loading`, the button keeps its width,
// swaps to spinner + loadingLabel, and a progress bar sweeps its
// bottom edge. Callers pass loading={mutation.isPending}.
export function Button({
  variant,
  size,
  loading = false,
  loadingLabel,
  className,
  children,
  disabled,
  ...props
}) {
  return (
    <button
      className={cn(
        buttonVariants({ variant, size }),
        loading && 'btn-loading',
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <>
          <LoaderCircle size={16} className="animate-spin" />
          {loadingLabel || children}
          <span className="btn-progress-bar" aria-hidden="true" />
        </>
      ) : (
        children
      )}
    </button>
  );
}
