import { z } from 'zod';
import { ISSUE_CATEGORIES, ISSUE_STATUSES } from './issues.constants.js';

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v === '' ? undefined : v));

export const reportIssueSchema = z.object({
  category: z.enum(ISSUE_CATEGORIES),
  title: z.string().trim().min(4, 'Give the problem a short title').max(140),
  description: z
    .string()
    .trim()
    .min(10, 'Describe the problem in a little more detail')
    .max(2000),
  // Final priority chosen in the wizard review step (AI suggestion
  // accepted/edited by the reporter; admin can still triage later).
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  // The reporter's own urgency pick, stored separately so the final
  // priority above never overwrites it. Optional: older clients that
  // only send severity fall back to that value server-side.
  reporterUrgency: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  reporterName: optionalText(100),
  reporterType: z.enum(['Teacher', 'Student', 'Staff', 'Visitor']).optional(),
  reporterContact: optionalText(100),
  // AI suggestion shown in the wizard review step (validated, stored
  // as suggestion only — human category/priority stay authoritative).
  // Multipart sends it as a JSON string.
  aiSuggestion: z
    .string()
    .max(4000)
    .optional()
    .transform((v) => {
      if (!v) return undefined;
      try {
        return JSON.parse(v);
      } catch {
        return undefined;
      }
    }),
});

export const listIssuesSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(ISSUE_STATUSES).optional(),
  category: z.enum(ISSUE_CATEGORIES).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assetId: z.string().uuid().optional(),
  assignedToId: z.union([z.string().uuid(), z.literal('unassigned')]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const assignIssueSchema = z.object({
  assignedToId: z.string().uuid().nullable(),
});

export const transitionIssueSchema = z.object({
  status: z.enum(ISSUE_STATUSES),
  note: optionalText(1000),
  resolutionNotes: optionalText(2000),
  maintenance: z
    .object({
      findings: z.string().trim().max(2000).optional(),
      workPerformed: z.string().trim().max(2000).optional(),
      partsUsed: optionalText(500),
      cost: z.coerce.number().min(0, 'Cost cannot be negative').max(10000000).optional(),
      timeSpentMinutes: z.coerce.number().int().min(0).max(10080).optional(),
      finalCondition: z
        .enum(['EXCELLENT', 'GOOD', 'FAIR', 'POOR', 'DAMAGED'])
        .optional(),
      performedAt: z.string().optional(),
      nextServiceDate: z.string().optional(),
    })
    .optional(),
});

export const triageIssueSchema = z.object({
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  category: z.enum(ISSUE_CATEGORIES).optional(),
  title: z.string().trim().min(4).max(140).optional(),
});
