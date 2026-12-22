import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { z } from 'zod';
import { safeUser } from '../auth/auth.service.js';

const router = Router();

// Admin-only user list. A technician calling this gets 403 from the API
// itself — the Phase 2 authorization checkpoint.
router.get(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        _count: {
          select: {
            assignedIssues: {
              where: {
                status: {
                  in: [
                    'REPORTED', 'ASSIGNED', 'INSPECTION_STARTED',
                    'MAINTENANCE_IN_PROGRESS', 'WAITING_FOR_PARTS', 'REOPENED',
                  ],
                },
              },
            },
          },
        },
      },
    });
    res.json({
      users: users.map((u) => ({
        ...safeUser(u),
        openJobs: u._count.assignedIssues,
      })),
    });
  }),
);

// For the assignment dropdown (Phase 5).
router.get(
  '/technicians',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const technicians = await prisma.user.findMany({
      where: { role: 'TECHNICIAN', isActive: true },
      orderBy: { name: 'asc' },
    });
    res.json({ technicians: technicians.map(safeUser) });
  }),
);


const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  speciality: z.string().trim().max(80).nullable().optional(),
  role: z.enum(['ADMIN', 'TECHNICIAN']).optional(),
  isActive: z.boolean().optional(),
});

// Admin edits a user. Safety rails: you cannot deactivate or demote
// yourself (lockout protection); deactivation revokes all sessions.
router.patch(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate(updateUserSchema),
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
    });
    if (!target) throw ApiError.notFound('User not found');
    if (target.id === req.user.id) {
      if (req.body.isActive === false) {
        throw ApiError.badRequest('You cannot deactivate your own account');
      }
      if (req.body.role && req.body.role !== 'ADMIN') {
        throw ApiError.badRequest('You cannot demote your own account');
      }
    }
    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: target.id },
        data: req.body,
      });
      if (req.body.isActive === false) {
        await tx.refreshToken.updateMany({
          where: { userId: target.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return updated;
    });
    res.json({ user: safeUser(user) });
  }),
);

export default router;
