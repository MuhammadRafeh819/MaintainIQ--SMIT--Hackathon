import { z } from 'zod';
import {
  ASSET_CATEGORIES,
  ASSET_CONDITIONS,
  ASSET_STATUSES,
} from './assets.constants.js';

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v === '' ? undefined : v));

const optionalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .optional()
  .transform((v) => (v ? new Date(`${v}T00:00:00.000Z`) : undefined));

// Trim + collapse internal whitespace so "Room  12" and " Room 12 "
// are the same location/name everywhere (locations list is derived
// from these values, so variants would split one place into two).
const normalizedText = (min, max, message) =>
  z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(min, message).max(max));

const assetFields = {
  name: normalizedText(2, 120, 'Asset name is required'),
  // Category is a closed enum (ASSET_CATEGORIES), not free text.
  category: z.enum(ASSET_CATEGORIES),
  location: normalizedText(1, 120, 'Location is required'),
  model: optionalText(120),
  serialNumber: optionalText(120),
  condition: z.enum(ASSET_CONDITIONS).default('GOOD'),
  assignedTechnicianId: z.string().uuid().nullable().optional(),
  lastServiceDate: optionalDate,
  nextServiceDate: optionalDate,
  notes: optionalText(2000),
};

const serviceDateRule = (data) =>
  !data.lastServiceDate ||
  !data.nextServiceDate ||
  data.nextServiceDate >= data.lastServiceDate;

export const createAssetSchema = z
  .object({
    ...assetFields,
    // Optional: leave blank and the server generates a unique code.
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9-]{2,39}$/, 'Letters, numbers and dashes only')
      .optional(),
    status: z.enum(ASSET_STATUSES).default('OPERATIONAL'),
  })
  .refine(serviceDateRule, {
    message: 'Next service cannot be before last service',
    path: ['nextServiceDate'],
  });

export const updateAssetSchema = z
  .object({
    ...assetFields,
    name: assetFields.name.optional(),
    category: z.enum(ASSET_CATEGORIES).optional(),
    location: assetFields.location.optional(),
    condition: z.enum(ASSET_CONDITIONS).optional(),
    status: z.enum(ASSET_STATUSES).optional(),
  })
  .refine(serviceDateRule, {
    message: 'Next service cannot be before last service',
    path: ['nextServiceDate'],
  });

export const listAssetsSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(ASSET_STATUSES).optional(),
  category: z.enum(ASSET_CATEGORIES).optional(),
  condition: z.enum(ASSET_CONDITIONS).optional(),
  location: z.string().trim().max(120).optional(),
  ids: z.string().max(2000).optional(),
  sort: z
    .enum(['updated_desc', 'created_desc', 'name_asc', 'name_desc'])
    .default('updated_desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
