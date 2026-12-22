import { prisma } from '../../lib/prisma.js';
import { OPEN_ISSUE_STATUSES } from '../issues/issues.constants.js';
import { healthScore, healthLabel } from '../assets/health.js';

const groupCount = (rows, key) =>
  Object.fromEntries(rows.map((row) => [row[key], row._count._all]));

export async function getSummary(user) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const in7Days = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
  const since14Days = new Date(today.getTime() - 13 * 24 * 60 * 60 * 1000);

  const [
    assetStatusRows,
    issueStatusRows,
    issuePriorityRows,
    issueCategoryRows,
    unassignedOpen,
    overdueAssets,
    dueSoonCount,
    recentActivity,
    recentIssues,
    myOpenCount,
    recentIssueDates,
    maintenanceCost,
    resolvedIssues,
  ] = await Promise.all([
    prisma.asset.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.issue.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.issue.groupBy({
      by: ['priority'],
      where: { status: { in: OPEN_ISSUE_STATUSES } },
      _count: { _all: true },
    }),
    prisma.issue.groupBy({ by: ['category'], _count: { _all: true } }),
    // Needs decision: ALL unassigned open issues, any priority —
    // a medium issue nobody owns still needs an admin decision.
    // Sorted (priority, then oldest) and capped below.
    prisma.issue.findMany({
      where: {
        status: { in: OPEN_ISSUE_STATUSES },
        assignedToId: null,
      },
      orderBy: { createdAt: 'asc' },
      include: {
        asset: { select: { id: true, code: true, name: true, location: true } },
      },
    }),
    prisma.asset.findMany({
      where: { status: { not: 'RETIRED' }, nextServiceDate: { lt: today } },
      orderBy: { nextServiceDate: 'asc' },
      take: 5,
      select: {
        id: true,
        code: true,
        name: true,
        location: true,
        status: true,
        nextServiceDate: true,
      },
    }),
    prisma.asset.count({
      where: {
        status: { not: 'RETIRED' },
        nextServiceDate: { gte: today, lte: in7Days },
      },
    }),
    prisma.assetHistory.findMany({
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        asset: { select: { id: true, code: true, name: true } },
      },
    }),
    prisma.issue.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        asset: { select: { id: true, code: true, name: true, location: true } },
        assignedTo: { select: { id: true, name: true } },
      },
    }),
    prisma.issue.count({
      where: { assignedToId: user.id, status: { in: OPEN_ISSUE_STATUSES } },
    }),
    prisma.issue.findMany({
      where: { createdAt: { gte: since14Days } },
      select: { createdAt: true },
    }),
    prisma.maintenanceRecord.aggregate({ _sum: { cost: true } }),
    prisma.issue.findMany({
      where: { resolvedAt: { not: null } },
      select: { createdAt: true, resolvedAt: true },
    }),
  ]);

  const assetsByStatus = groupCount(assetStatusRows, 'status');
  const issuesByStatus = groupCount(issueStatusRows, 'status');
  const totalAssets = Object.values(assetsByStatus).reduce((a, b) => a + b, 0);
  const openIssues = OPEN_ISSUE_STATUSES.reduce(
    (sum, status) => sum + (issuesByStatus[status] || 0),
    0,
  );
  // Priority rank sort in JS: critical first, oldest first within a
  // priority. (Explicit rank, not DB enum ordering.)
  const PRIORITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  const needsDecisionAll = [...unassignedOpen].sort(
    (a, b) =>
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      a.createdAt - b.createdAt,
  );
  const needsDecision = needsDecisionAll.slice(0, 10);
  const needsDecisionTotal = needsDecisionAll.length;
  // Back-compat fields keep their old HIGH/CRITICAL-only meaning.
  const criticalUnassigned = needsDecisionAll
    .filter((i) => ['HIGH', 'CRITICAL'].includes(i.priority))
    .slice(0, 5);
  const criticalUnassignedCount = needsDecisionAll.filter((i) =>
    ['HIGH', 'CRITICAL'].includes(i.priority),
  ).length;
  const unassigned = needsDecisionTotal;
  const overdueCount = await prisma.asset.count({
    where: { status: { not: 'RETIRED' }, nextServiceDate: { lt: today } },
  });
  const reportedToday = await prisma.issue.count({
    where: { createdAt: { gte: today } },
  });
  const outOfServiceAssets = await prisma.asset.findMany({
    where: { status: 'OUT_OF_SERVICE' },
    orderBy: { updatedAt: 'desc' },
    take: 5,
    select: { id: true, code: true, name: true, location: true, condition: true },
  });

  // Health watch list: lowest health scores from real fields.
  const since90 = new Date(Date.now() - 90 * 86400000);
  const watchAssets = await prisma.asset.findMany({
    where: { status: { not: 'RETIRED' } },
    select: {
      id: true, code: true, name: true, location: true,
      status: true, condition: true, nextServiceDate: true,
      issues: {
        select: { status: true, priority: true, createdAt: true, category: true },
      },
    },
  });
  const healthWatch = watchAssets
    .map((asset) => {
      const open = asset.issues.filter((i) =>
        OPEN_ISSUE_STATUSES.includes(i.status),
      );
      const recent = asset.issues.filter((i) => i.createdAt >= since90);
      const score = healthScore(asset, {
        openIssues: open.length,
        openCritical: open.filter((i) => i.priority === 'CRITICAL').length,
        recentIssues: recent.length,
      });
      return {
        id: asset.id, code: asset.code, name: asset.name,
        location: asset.location, status: asset.status,
        health: score, healthLabel: healthLabel(score),
        recentIssues: recent.length,
      };
    })
    .sort((a, b) => a.health - b.health)
    .slice(0, 4);
  const repeatAsset = [...healthWatch]
    .filter((a) => a.recentIssues >= 3)
    .sort((a, b) => b.recentIssues - a.recentIssues)[0];
  const aiInsight = repeatAsset
    ? `${repeatAsset.name} failed ${repeatAsset.recentIssues}x in 90 days — replacement / root-cause review recommended.`
    : null;

  // Issues reported per day, last 14 days (analytics spark-bars).
  const perDay = Array.from({ length: 14 }, (_, i) => {
    const date = new Date(since14Days.getTime() + i * 24 * 60 * 60 * 1000);
    return { date: date.toISOString().slice(0, 10), count: 0 };
  });
  for (const issue of recentIssueDates) {
    const key = issue.createdAt.toISOString().slice(0, 10);
    const bucket = perDay.find((d) => d.date === key);
    if (bucket) bucket.count += 1;
  }

  const avgResolutionHours = resolvedIssues.length
    ? Math.round(
        (resolvedIssues.reduce(
          (sum, i) => sum + (i.resolvedAt - i.createdAt),
          0,
        ) /
          resolvedIssues.length /
          3600000) *
          10,
      ) / 10
    : null;

  return {
    kpis: {
      totalAssets,
      operational: assetsByStatus.OPERATIONAL || 0,
      outOfService: assetsByStatus.OUT_OF_SERVICE || 0,
      openIssues,
      unassigned,
      overdueService: overdueCount,
      criticalUnassigned: criticalUnassignedCount,
      reportedToday,
      dueSoonService: dueSoonCount,
      myOpenIssues: myOpenCount,
      maintenanceCostTotal: Number(maintenanceCost._sum.cost || 0),
      avgResolutionHours,
    },
    assetsByStatus,
    issuesByStatus,
    openByPriority: groupCount(issuePriorityRows, 'priority'),
    issuesByCategory: groupCount(issueCategoryRows, 'category'),
    criticalUnassigned,
    needsDecision,
    needsDecisionTotal,
    overdueAssets,
    recentIssues,
    recentActivity: recentActivity.map((event) => ({
      id: event.id,
      action: event.action,
      details: event.details,
      actorName: event.actorName,
      createdAt: event.createdAt,
      asset: event.asset,
    })),
    issuesPerDay: perDay,
    outOfServiceAssets,
    healthWatch,
    aiInsight,
    badges: {
      criticalUnassigned: criticalUnassignedCount,
      openIssues,
      overdueService: overdueCount,
    },
  };
}
