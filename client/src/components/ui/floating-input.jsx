import { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../lib/utils.js';

// Floating label input: label sits inside the field, then floats up
// and shrinks on focus or when filled (peer + placeholder-shown).
// Works with React Hook Form register() spread and controlled use.
// Pass type="password" to get the show/hide eye toggle.
export const FloatingInput = forwardRef(function FloatingInput(
  { label, id, className, inputClassName, type = 'text', ...props },
  ref,
) {
  const autoId = useId();
  const inputId = id || autoId;
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  return (
    <div className={cn('relative', className)}>
      <input
        ref={ref}
        id={inputId}
        type={isPassword && visible ? 'text' : type}
        placeholder=" "
        className={cn(
          'peer w-full rounded-lg border border-border bg-card px-3.5 pt-5 pb-1.5 text-sm outline-none transition focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20',
          isPassword && 'pr-11',
          inputClassName,
        )}
        {...props}
      />
      <label
        htmlFor={inputId}
        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-muted transition-all duration-150 peer-focus:top-[7px] peer-focus:translate-y-0 peer-focus:text-[11px] peer-focus:font-medium peer-focus:text-brand-700 peer-[:not(:placeholder-shown)]:top-[7px] peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-[11px] peer-[:not(:placeholder-shown)]:font-medium"
      >
        {label}
      </label>
      {isPassword && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => setVisible((v) => !v)}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-ink"
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      )}
    </div>
  );
});
