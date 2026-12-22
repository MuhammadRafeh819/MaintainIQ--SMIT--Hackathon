import { motion } from 'motion/react';
import { labelize } from '../../lib/constants.js';

// Status = dot + label, never color alone.
const STYLES = {
  OPERATIONAL: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ISSUE_REPORTED: 'bg-amber-50 text-amber-700 border-amber-200',
  UNDER_INSPECTION: 'bg-blue-50 text-blue-700 border-blue-200',
  UNDER_MAINTENANCE: 'bg-amber-50 text-amber-700 border-amber-200',
  OUT_OF_SERVICE: 'bg-red-50 text-red-700 border-red-200',
  RETIRED: 'bg-gray-100 text-gray-500 border-gray-200',
  REPORTED: 'bg-amber-50 text-amber-700 border-amber-200',
  ASSIGNED: 'bg-blue-50 text-blue-700 border-blue-200',
  INSPECTION_STARTED: 'bg-blue-50 text-blue-700 border-blue-200',
  MAINTENANCE_IN_PROGRESS: 'bg-violet-50 text-violet-700 border-violet-200',
  WAITING_FOR_PARTS: 'bg-orange-50 text-orange-700 border-orange-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CLOSED: 'bg-gray-100 text-gray-500 border-gray-200',
  REOPENED: 'bg-red-50 text-red-700 border-red-200',
};

const DOTS = {
  OPERATIONAL: 'bg-emerald-500',
  ISSUE_REPORTED: 'bg-amber-500',
  UNDER_INSPECTION: 'bg-blue-500',
  UNDER_MAINTENANCE: 'bg-amber-500',
  OUT_OF_SERVICE: 'bg-red-500',
  RETIRED: 'bg-gray-400',
  REPORTED: 'bg-amber-500',
  ASSIGNED: 'bg-blue-500',
  INSPECTION_STARTED: 'bg-blue-500',
  MAINTENANCE_IN_PROGRESS: 'bg-violet-500',
  WAITING_FOR_PARTS: 'bg-orange-500',
  RESOLVED: 'bg-emerald-500',
  CLOSED: 'bg-gray-400',
  REOPENED: 'bg-red-500',
};

export default function StatusPill({ status }) {
  return (
    <motion.span
      key={status}
      initial={{ scale: 0.85, opacity: 0.6 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 550, damping: 22 }}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${STYLES[status] || STYLES.RETIRED}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[status] || DOTS.RETIRED}`} />
      {labelize(status)}
    </motion.span>
  );
}
