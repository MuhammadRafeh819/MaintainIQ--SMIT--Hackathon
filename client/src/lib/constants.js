export const ASSET_CATEGORIES = [
  'HVAC',
  'Electrical',
  'Plumbing',
  'IT Equipment',
  'Furniture',
  'Machinery',
  'Vehicle',
  'Safety Equipment',
  'Appliance',
  'Other',
];

export const ASSET_STATUSES = [
  'OPERATIONAL',
  'ISSUE_REPORTED',
  'UNDER_INSPECTION',
  'UNDER_MAINTENANCE',
  'OUT_OF_SERVICE',
  'RETIRED',
];

export const ASSET_CONDITIONS = ['EXCELLENT', 'GOOD', 'FAIR', 'POOR', 'DAMAGED'];

export const labelize = (value) =>
  (value || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const formatDate = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const timeAgo = (value) => {
  const seconds = Math.floor((Date.now() - new Date(value)) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(value);
};

export const ISSUE_CATEGORIES = [
  'Not Working',
  'Noise / Vibration',
  'Leakage',
  'Electrical',
  'Damage',
  'Cleaning',
  'Safety Hazard',
  'Other',
];

export const ISSUE_STATUSES = [
  'REPORTED',
  'ASSIGNED',
  'INSPECTION_STARTED',
  'MAINTENANCE_IN_PROGRESS',
  'WAITING_FOR_PARTS',
  'RESOLVED',
  'CLOSED',
  'REOPENED',
];

export const ISSUE_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export const ISSUE_TRANSITIONS = {
  REPORTED: ['ASSIGNED', 'CLOSED'],
  ASSIGNED: ['INSPECTION_STARTED', 'REPORTED'],
  INSPECTION_STARTED: ['MAINTENANCE_IN_PROGRESS', 'WAITING_FOR_PARTS', 'RESOLVED'],
  MAINTENANCE_IN_PROGRESS: ['WAITING_FOR_PARTS', 'RESOLVED'],
  WAITING_FOR_PARTS: ['MAINTENANCE_IN_PROGRESS', 'RESOLVED'],
  RESOLVED: ['CLOSED', 'REOPENED'],
  CLOSED: ['REOPENED'],
  REOPENED: ['ASSIGNED', 'INSPECTION_STARTED'],
};
