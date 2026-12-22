import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

// Number odometer: counts/rolls to the new value over ~600ms with
// tabular figures so the width does not jitter. Non-numeric values
// render as-is; reduced-motion users get the final value instantly.
export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className,
}) {
  const reduce = useReducedMotion();
  const numeric = typeof value === 'number' && Number.isFinite(value);
  const [display, setDisplay] = useState(numeric ? 0 : value);
  const fromRef = useRef(0);

  useEffect(() => {
    if (!numeric) {
      setDisplay(value);
      return undefined;
    }
    if (reduce) {
      fromRef.current = value;
      setDisplay(value);
      return undefined;
    }
    const from = fromRef.current;
    if (from === value) {
      setDisplay(value);
      return undefined;
    }
    const start = performance.now();
    const duration = 600;
    let frame;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (value - from) * eased;
      setDisplay(current);
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      fromRef.current = value;
    };
  }, [value, numeric, reduce]);

  if (!numeric) return <span className={className}>{value}</span>;
  const formatted = Number(display).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return (
    <span className={`tabular-nums ${className || ''}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
