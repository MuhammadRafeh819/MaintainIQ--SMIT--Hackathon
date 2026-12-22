import { z } from 'zod';

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v === '' ? undefined : v));

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .transform((v) => new Date(`${v}T00:00:00.000Z`));

export const createMaintenanceSchema = z
  .object({
    assetId: z.string().uuid(),
    issueId: z.string().uuid().optional(),
    technicianId: z.string().uuid().optional(),
    type: z
      .enum(['PREVENTIVE', 'CORRECTIVE', 'INSPECTION', 'REPAIR'])
      .default('PREVENTIVE'),
    title: z.string().trim().min(4, 'Give the work a short title').max(140),
    description: optionalText(2000),
    partsUsed: optionalText(500),
    cost: z.coerce.number().min(0).max(100000000).optional(),
    performedAt: dateField,
    nextServiceDate: dateField.optional(),
  })
  .refine(
    (d) => !d.nextServiceDate || d.nextServiceDate > d.performedAt,
    {
      message: 'Next service must be after the performed date',
      path: ['nextServiceDate'],
    },
  );

export const listMaintenanceSchema = z.object({
  assetId: z.string().uuid().optional(),
  technicianId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
