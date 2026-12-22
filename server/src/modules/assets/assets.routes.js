import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate, validateQuery } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createAssetSchema,
  listAssetsSchema,
  updateAssetSchema,
} from './assets.schema.js';
import * as service from './assets.service.js';
import { prisma } from '../../lib/prisma.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/',
  validateQuery(listAssetsSchema),
  asyncHandler(async (req, res) => {
    res.json(await service.listAssets(req.query));
  }),
);

router.post(
  '/',
  requireRole('ADMIN'),
  validate(createAssetSchema),
  asyncHandler(async (req, res) => {
    const actor = await actorOf(req);
    res.status(201).json({ asset: await service.createAsset(actor, req.body) });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json({
      asset: await service.getAsset(req.params.id),
      stats: await service.getAssetStats(req.params.id),
    });
  }),
);

router.patch(
  '/:id',
  requireRole('ADMIN'),
  validate(updateAssetSchema),
  asyncHandler(async (req, res) => {
    const actor = await actorOf(req);
    res.json({ asset: await service.updateAsset(actor, req.params.id, req.body) });
  }),
);

router.post(
  '/:id/retire',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const actor = await actorOf(req);
    res.json({ asset: await service.retireAsset(actor, req.params.id) });
  }),
);

router.get(
  '/:id/history',
  asyncHandler(async (req, res) => {
    res.json({ history: await service.getAssetHistory(req.params.id) });
  }),
);

// History needs the actor's display name, not just the token's id/role.
async function actorOf(req) {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, name: true, role: true },
  });
  return user ?? { id: req.user.id, name: 'Unknown', role: req.user.role };
}

export default router;
