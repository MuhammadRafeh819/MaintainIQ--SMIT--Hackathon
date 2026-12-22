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

export const ASSET_CONDITIONS = [
  'EXCELLENT',
  'GOOD',
  'FAIR',
  'POOR',
  'DAMAGED',
];

// Short prefix used in generated asset codes, e.g. ITEQ-RM12-1042.
export const CATEGORY_PREFIX = {
  HVAC: 'HVAC',
  Electrical: 'ELEC',
  Plumbing: 'PLUM',
  'IT Equipment': 'ITEQ',
  Furniture: 'FURN',
  Machinery: 'MACH',
  Vehicle: 'VEHI',
  'Safety Equipment': 'SAFE',
  Appliance: 'APPL',
  Other: 'GEN',
};
