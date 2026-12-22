import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { rateLimit } from '../../middleware/rateLimit.js';
import {
  acceptInviteSchema,
  forgotPasswordSchema,
  inviteSchema,
  loginSchema,
  resetPasswordSchema,
  updateMeSchema,
} from './auth.schema.js';
import * as controller from './auth.controller.js';
import * as authService from './auth.service.js';

const router = Router();

// Brute-force guard: 10 login attempts per 15 minutes per IP.
router.post(
  '/login',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10, skipSuccessfulRequests: true, message: 'Too many login attempts, try again later' }),
  validate(loginSchema),
  asyncHandler(controller.login),
);
router.post('/refresh', asyncHandler(controller.refresh));
router.post('/logout', asyncHandler(controller.logout));
router.get('/me', requireAuth, asyncHandler(controller.me));
router.patch(
  '/me',
  requireAuth,
  validate(updateMeSchema),
  asyncHandler(async (req, res) => {
    res.json({ user: await authService.updateMe(req.user.id, req.body) });
  }),
);
router.get(
  '/me/summary',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ summary: await authService.mySummary(req.user.id) });
  }),
);

// Invite-only onboarding: only an admin can create accounts.
router.post(
  '/invite',
  requireAuth,
  requireRole('ADMIN'),
  validate(inviteSchema),
  asyncHandler(controller.invite),
);
router.get(
  '/invites',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    res.json({ invites: await authService.listPendingInvites() });
  }),
);
router.delete(
  '/invites/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    res.json(await authService.revokeInvite(req.params.id));
  }),
);
router.post(
  '/accept-invite',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }),
  validate(acceptInviteSchema),
  asyncHandler(controller.acceptInvite),
);

router.post(
  '/forgot-password',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }),
  validate(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    res.json(await authService.forgotPassword(req.body.email));
  }),
);
router.post(
  '/reset-password',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }),
  validate(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    res.json(await authService.resetPassword(req.body.token, req.body.password));
  }),
);
// Admin generates a reset link to share manually (no SMTP needed).
router.post(
  '/users/:id/reset-link',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    res.json(await authService.adminResetLink(req.params.id));
  }),
);

export default router;
