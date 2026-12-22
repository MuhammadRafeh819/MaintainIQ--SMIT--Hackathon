import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { prisma } from '../../lib/prisma.js';
import { OPEN_ISSUE_STATUSES } from '../issues/issues.constants.js';

const router = Router();

const median = (nums) => {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
};

// GET /api/v1/analytics/summary?days=30|90|365 — all real data.
router.get(
  '/summary',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const days = [30, 90, 365].includes(Number(req.query.days))
      ? Number(req.query.days)
      : 90;
    const since = new Date(Date.now() - days * 86400000);

    const [issues, records, technicians, reopenedCount, resolvedCount] =
      await Promise.all([
        prisma.issue.findMany({
          where: { createdAt: { gte: since } },
          select: {
            id: true,
            priority: true,
            status: true,
            createdAt: true,
            resolvedAt: true,
            asset: { select: { id: true, name: true, code: true, category: true } },
          },
        }),
        prisma.maintenanceRecord.findMany({
          where: { performedAt: { gte: since } },
          select: {
            cost: true,
            asset: { select: { category: true } },
          },
        }),
        prisma.user.findMany({
          where: { role: 'TECHNICIAN', isActive: true },
          select: {
            id: true,
            name: true,
            speciality: true,
            _count: {
              select: {
                assignedIssues: {
                  where: { status: { in: OPEN_ISSUE_STATUSES } },
                },
              },
            },
          },
          orderBy: { name: 'asc' },
        }),
        prisma.assetHistory.count({
          where: { action: 'ISSUE_REOPENED', createdAt: { gte: since } },
        }),
        prisma.issue.count({
          where: { resolvedAt: { gte: since } },
        }),
      ]);

    const resolutionHours = issues
      .filter((i) => i.resolvedAt)
      .map((i) => (i.resolvedAt - i.createdAt) / 3600000);
    const avgResolutionHours = resolutionHours.length
      ? Math.round(
          (resolutionHours.reduce((a, b) => a + b, 0) /
            resolutionHours.length) *
            10,
        ) / 10
      : null;

    const byPriority = {};
    for (const priority of ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']) {
      const hours = issues
        .filter((i) => i.priority === priority && i.resolvedAt)
        .map((i) => (i.resolvedAt - i.createdAt) / 3600000);
      byPriority[priority] = hours.length
        ? Math.round(median(hours) * 10) / 10
        : null;
    }

    const repeatMap = new Map();
    for (const issue of issues) {
      const entry = repeatMap.get(issue.asset.id) || {
        assetId: issue.asset.id,
        name: issue.asset.name,
        code: issue.asset.code,
        count: 0,
      };
      entry.count += 1;
      repeatMap.set(issue.asset.id, entry);
    }
    const repeatFailures = [...repeatMap.values()]
      .filter((a) => a.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const costByCategory = {};
    let maintenanceCost = 0;
    for (const record of records) {
      const cost = Number(record.cost || 0);
      maintenanceCost += cost;
      const cat = record.asset?.category || 'Other';
      costByCategory[cat] = (costByCategory[cat] || 0) + cost;
    }

    res.json({
      days,
      avgResolutionHours,
      criticalMedianHours: byPriority.CRITICAL,
      reopenRate:
        resolvedCount > 0
          ? Math.round((reopenedCount / resolvedCount) * 100)
          : 0,
      maintenanceCost,
      repeatFailureCount: repeatFailures.filter((a) => a.count >= 3).length,
      repeatFailures,
      costByCategory: Object.entries(costByCategory)
        .map(([category, cost]) => ({ category, cost }))
        .sort((a, b) => b.cost - a.cost),
      resolutionByPriority: byPriority,
      technicianLoad: technicians.map((t) => ({
        id: t.id,
        name: t.name,
        speciality: t.speciality,
        openJobs: t._count.assignedIssues,
      })),
    });
  }),
);

export default router;
