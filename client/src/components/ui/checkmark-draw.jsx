import { motion, useReducedMotion } from 'motion/react';

// Checkmark draw: circle then tick stroke-draw in sequence.
export function CheckmarkDraw({ size = 72, className }) {
  const reduce = useReducedMotion();
  const draw = (delay, duration) =>
    reduce
      ? { initial: { pathLength: 1 }, animate: { pathLength: 1 } }
      : {
          initial: { pathLength: 0 },
          animate: { pathLength: 1 },
          transition: { delay, duration, ease: 'easeOut' },
        };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 72 72"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <motion.circle
        cx="36"
        cy="36"
        r="32"
        stroke="#0f766e"
        strokeWidth="4"
        strokeLinecap="round"
        transform="rotate(-90 36 36)"
        {...draw(0, 0.55)}
      />
      <motion.path
        d="M22 37.5 L32 47 L51 27"
        stroke="#0f766e"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        {...draw(0.45, 0.35)}
      />
    </svg>
  );
}
