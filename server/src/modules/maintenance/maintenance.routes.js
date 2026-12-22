import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate, validateQuery } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createMaintenanceSchema,
  listMaintenanceSchema,
} from './maintenance.schema.js';
import * as service from './maintenance.service.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/schedule',
  asyncHandler(async (req, res) => {
    res.json(await service.getSchedule());
  }),
);

router.get(
  '/',
  validateQuery(listMaintenanceSchema),
  asyncHandler(async (req, res) => {
    res.json(await service.listMaintenance(req.query));
  }),
);

router.post(
  '/',
  validate(createMaintenanceSchema),
  asyncHandler(async (req, res) => {
    res
      .status(201)
      .json({ record: await service.createMaintenance(req.user, req.body) });
  }),
);

export default router;
