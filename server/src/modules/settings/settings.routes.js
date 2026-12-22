import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { getSettings, updateSettings } from './settings.service.js';
import { CATEGORY_PREFIX } from '../assets/assets.constants.js';
import { prisma } from '../../lib/prisma.js';

const router = Router();

const updateSchema = z.object({
  organisationName: z.string().trim().min(2).max(120).optional(),
  supportPhone: z.string().trim().max(40).nullable().optional(),
  timezone: z.string().trim().min(3).max(60).optional(),
  publicMessage: z.string().trim().max(300).nullable().optional(),
  aiTriageEnabled: z.boolean().optional(),
  aiSummaryEnabled: z.boolean().optional(),
  romanUrduEnabled: z.boolean().optional(),
});

// Public subset: org name/message printed on labels + public page,
// timezone for date formatting, and the AI-summary toggle so the
// issue page (incl. technicians, who cannot read full settings)
// knows whether to offer the summary button. None of this is
// sensitive. Authenticated GET / below returns the full settings.
router.get(
  '/public',
  asyncHandler(async (req, res) => {
    const s = await getSettings();
    res.json({
      organisationName: s.organisationName,
      supportPhone: s.supportPhone,
      publicMessage: s.publicMessage,
      timezone: s.timezone,
      aiSummaryEnabled: s.aiSummaryEnabled,
    });
  }),
);

router.get(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const [settings, locationRows, categoryRows] = await Promise.all([
      getSettings(),
      prisma.asset.groupBy({ by: ['location'], _count: { _all: true } }),
      prisma.asset.groupBy({ by: ['category'], _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(
      categoryRows.map((r) => [r.category, r._count._all]),
    );
    res.json({
      settings,
      categories: Object.entries(CATEGORY_PREFIX).map(([name, prefix]) => ({
        name,
        prefix,
        count: counts[name] || 0,
      })),
      locations: locationRows
        .map((r) => ({ name: r.location, count: r._count._all }))
        .sort((a, b) => b.count - a.count),
    });
  }),
);

router.patch(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate(updateSchema),
  asyncHandler(async (req, res) => {
    res.json({ settings: await updateSettings(req.body) });
  }),
);

export default router;
