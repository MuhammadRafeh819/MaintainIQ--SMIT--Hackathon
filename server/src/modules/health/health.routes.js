import { Router } from 'express';
import { env } from '../../config/env.js';

const router = Router();

// GET /api/v1/health — proves the API is alive. Used by the Phase 1
// dashboard checkpoint and later by deployment health checks.
router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'maintainiq-api',
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

export default router;
