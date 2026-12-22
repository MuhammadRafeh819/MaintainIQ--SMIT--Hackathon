import { motion } from 'motion/react';
import { labelize } from '../../lib/constants.js';

const STYLES = {
  CRITICAL: 'bg-red-600 text-white border-red-600',
  HIGH: 'bg-red-50 text-red-700 border-red-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  LOW: 'bg-gray-100 text-gray-600 border-gray-200',
};

export default function PriorityPill({ priority }) {
  return (
    <motion.span
      key={priority}
      initial={{ scale: 0.85, opacity: 0.6 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 550, damping: 22 }}
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STYLES[priority] || STYLES.LOW}`}
    >
      {labelize(priority)}
    </motion.span>
  );
}

export function HealthBar({ score }) {
  const color =
    score >= 65 ? 'bg-emerald-500' : score >= 45 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 w-20 overflow-hidden rounded-full bg-surface">
        <span
          className={`block h-full rounded-full ${color}`}
          style={{ width: `${score}%` }}
        />
      </span>
      <span className="text-sm font-semibold">{score}%</span>
    </span>
  );
}

export const ageLabel = (value) => {
  const minutes = Math.floor((Date.now() - new Date(value)) / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d`;
};
