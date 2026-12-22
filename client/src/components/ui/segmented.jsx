import { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils.js';

// Tap pill glide: the active background is one shared element that
// springs between options (Motion layoutId), instead of each button
// toggling its own background.
export function Segmented({ value, onChange, options, className, ariaLabel }) {
  const id = useId();
  const reduce = useReducedMotion();
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex rounded-lg border border-border bg-card p-1',
        className,
      )}
    >
      {options.map(({ value: optionValue, label, icon: Icon }) => {
        const active = value === optionValue;
        return (
          <button
            key={optionValue}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(optionValue)}
            className={cn(
              'relative flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
              active ? 'text-white' : 'text-muted hover:text-ink',
            )}
          >
            {active && (
              <motion.span
                layoutId={`segmented-pill-${id}`}
                className="absolute inset-0 rounded-md bg-brand-700"
                transition={
                  reduce
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 500, damping: 38 }
                }
              />
            )}
            <span className="relative z-10 flex items-center gap-1.5">
              {Icon && <Icon size={15} />}
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
