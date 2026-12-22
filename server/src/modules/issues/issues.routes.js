import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate, validateQuery } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  assignIssueSchema,
  listIssuesSchema,
  transitionIssueSchema,
  triageIssueSchema,
} from './issues.schema.js';
import * as service from './issues.service.js';
import { generateMaintenanceSummary } from '../ai/summary.service.js';

const router = Router();

router.use(requireAuth);

// Queue + detail + workflow actions (assign/transition/triage).
router.get(
  '/',
  validateQuery(listIssuesSchema),
  asyncHandler(async (req, res) => {
    res.json(await service.listIssues(req.query));
  }),
);

router.get(
  '/my-work',
  asyncHandler(async (req, res) => {
    res.json(await service.myWork(req.user.id));
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json({ issue: await service.getIssue(req.params.id) });
  }),
);


router.patch(
  '/:id/assign',
  requireRole('ADMIN'),
  validate(assignIssueSchema),
  asyncHandler(async (req, res) => {
    res.json({
      issue: await service.assignIssue(req.user, req.params.id, req.body.assignedToId),
    });
  }),
);

router.post(
  '/:id/transition',
  validate(transitionIssueSchema),
  asyncHandler(async (req, res) => {
    res.json({
      issue: await service.transitionIssue(req.user, req.params.id, req.body),
    });
  }),
);

router.patch(
  '/:id',
  requireRole('ADMIN'),
  validate(triageIssueSchema),
  asyncHandler(async (req, res) => {
    res.json({
      issue: await service.triageIssue(req.user, req.params.id, req.body),
    });
  }),
);


// AI maintenance summary (admin or assigned technician; service
// enforces ownership, the Settings toggle, and record-exists).
router.post(
  '/:id/maintenance-summary',
  asyncHandler(async (req, res) => {
    res.json(await generateMaintenanceSummary(req.user, req.params.id));
  }),
);

router.post(
  '/:id/ai-triage',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    res.json(await service.rerunAiTriage(req.user, req.params.id));
  }),
);

export default router;
