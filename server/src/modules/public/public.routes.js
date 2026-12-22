import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { getPublicAsset } from '../assets/assets.service.js';
import { reportIssue, trackIssue } from '../issues/issues.service.js';
import { reportIssueSchema } from '../issues/issues.schema.js';
import { uploadEvidence, verifyEvidenceFiles } from '../../middleware/upload.js';
import { rateLimit } from '../../middleware/rateLimit.js';
import { prisma } from '../../lib/prisma.js';
import { triageIssue } from '../ai/triage.service.js';
import { validate } from '../../middleware/validate.js';
import { z } from 'zod';
import { ISSUE_CATEGORIES } from '../issues/issues.constants.js';

const router = Router();

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const assertPublicId = (publicId) => {
  if (!UUID_RE.test(publicId)) throw ApiError.notFound('Asset not found');
};

// GET /api/v1/public/assets/:publicId — the QR landing data.
// No login. Safe fields only (enforced in the service select).
router.get(
  '/assets/:publicId',
  asyncHandler(async (req, res) => {
    assertPublicId(req.params.publicId);
    res.json({ asset: await getPublicAsset(req.params.publicId) });
  }),
);

// POST /api/v1/public/assets/:publicId/issues — report a problem.
// Multipart: text fields + up to 3 evidence photos.
router.post(
  '/assets/:publicId/issues',
  rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 20,
    message: 'Too many reports from this connection, please try again later',
  }),
  uploadEvidence,
  verifyEvidenceFiles,
  asyncHandler(async (req, res) => {
    assertPublicId(req.params.publicId);
    const parsed = reportIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      const fields = {};
      for (const issue of parsed.error.issues) {
        fields[issue.path.join('.') || '_'] = issue.message;
      }
      throw ApiError.badRequest('Please check the report form', fields);
    }
    const evidenceUrls = (req.files || []).map(
      (file) => `/uploads/issues/${file.filename}`,
    );
    const result = await reportIssue(
      req.params.publicId,
      parsed.data,
      evidenceUrls,
    );
    res.status(201).json({
      issue: {
        issueNumber: result.issue.issueNumber,
        title: result.issue.title,
        status: result.issue.status,
        createdAt: result.issue.createdAt,
        asset: {
          code: result.issue.asset.code,
          name: result.issue.asset.name,
          location: result.issue.asset.location,
        },
      },
      possibleDuplicateOf: result.possibleDuplicateOf,
      trackingPath: `/track/${result.issue.issueNumber}`,
    });
  }),
);

const triagePreviewSchema = z.object({
  category: z.enum(ISSUE_CATEGORIES),
  title: z.string().trim().min(4).max(140),
  description: z.string().trim().min(10).max(2000),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
});

// POST /api/v1/public/assets/:publicId/triage — wizard review step.
// Returns a suggestion the reporter can accept or edit before submit.
router.post(
  '/assets/:publicId/triage',
  rateLimit({ windowMs: 60 * 60 * 1000, max: 30 }),
  validate(triagePreviewSchema),
  asyncHandler(async (req, res) => {
    assertPublicId(req.params.publicId);
    const asset = await prisma.asset.findUnique({
      where: { publicId: req.params.publicId },
    });
    if (!asset) throw ApiError.notFound('Asset not found');
    const suggestion = await triageIssue({ asset, ...req.body });
    res.json({ suggestion });
  }),
);

// GET /api/v1/public/track/:issueNumber — reporter tracking, safe fields.
router.get(
  '/track/:issueNumber',
  rateLimit({ windowMs: 60 * 1000, max: 60 }),
  asyncHandler(async (req, res) => {
    res.json({ issue: await trackIssue(req.params.issueNumber.toUpperCase()) });
  }),
);

export default router;
