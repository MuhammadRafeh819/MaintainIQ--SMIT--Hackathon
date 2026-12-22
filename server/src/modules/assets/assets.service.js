import { randomInt } from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { CATEGORY_PREFIX } from './assets.constants.js';
import { OPEN_ISSUE_STATUSES } from '../issues/issues.constants.js';
import { healthScore, healthLabel } from './health.js';

const technicianSelect = {
  select: { id: true, name: true, email: true, role: true },
};

const withTechnician = { assignedTechnician: technicianSelect };

function locationSlug(location) {
  const slug = location
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6);
  return slug || 'LOC';
}

function generateCode(category, location) {
  const prefix = CATEGORY_PREFIX[category] || 'GEN';
  return `${prefix}-${locationSlug(location)}-${randomInt(1000, 10000)}`;
}

async function assertTechnician(id) {
  if (!id) return;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.role !== 'TECHNICIAN' || !user.isActive) {
    throw ApiError.badRequest('Assigned user must be an active technician', {
      assignedTechnicianId: 'Select an active technician',
    });
  }
}

async function recordHistory(tx, { assetId, actor, action, details }) {
  await tx.assetHistory.create({
    data: {
      assetId,
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? 'System',
      action,
      details,
    },
  });
}

export async function listAssets(query) {
  const where = {};
  if (query.status) where.status = query.status;
  if (query.category) where.category = query.category;
  if (query.condition) where.condition = query.condition;
  if (query.location) where.location = query.location;
  if (query.ids) {
    where.id = { in: query.ids.split(',').filter(Boolean) };
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { code: { contains: query.search, mode: 'insensitive' } },
      { location: { contains: query.search, mode: 'insensitive' } },
      { model: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const orderBy = {
    updated_desc: { updatedAt: 'desc' },
    created_desc: { createdAt: 'desc' },
    name_asc: { name: 'asc' },
    name_desc: { name: 'desc' },
  }[query.sort];

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const [total, assets, locationRows, totalAll, operational, overdue] =
    await Promise.all([
      prisma.asset.count({ where }),
      prisma.asset.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          ...withTechnician,
          _count: {
            select: {
              issues: { where: { status: { in: OPEN_ISSUE_STATUSES } } },
            },
          },
          issues: {
            where: { status: { in: OPEN_ISSUE_STATUSES } },
            select: { priority: true },
          },
        },
      }),
      prisma.asset.groupBy({ by: ['location'], _count: { _all: true } }),
      prisma.asset.count(),
      prisma.asset.count({ where: { status: 'OPERATIONAL' } }),
      prisma.asset.count({
        where: { status: { not: 'RETIRED' }, nextServiceDate: { lt: today } },
      }),
    ]);

  return {
    assets: assets.map(({ _count, issues, ...asset }) => ({
      ...asset,
      openIssues: _count.issues,
      hasCritical: issues.some((i) => i.priority === 'CRITICAL'),
      hasHigh: issues.some((i) => i.priority === 'HIGH'),
    })),
    locations: locationRows.map((r) => r.location).sort(),
    summary: { total: totalAll, operational, overdue },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getAsset(id) {
  const asset = await prisma.asset.findUnique({
    where: { id },
    include: withTechnician,
  });
  if (!asset) throw ApiError.notFound('Asset not found');
  return asset;
}

// Detail stats: health, cost, issue totals, repeat category (real data).
export async function getAssetStats(id) {
  const asset = await getAsset(id);
  const since90 = new Date(Date.now() - 90 * 86400000);
  const [issues, costAgg] = await Promise.all([
    prisma.issue.findMany({
      where: { assetId: id },
      select: {
        status: true, priority: true, category: true,
        createdAt: true, resolvedAt: true,
      },
    }),
    prisma.maintenanceRecord.aggregate({
      where: { assetId: id },
      _sum: { cost: true },
    }),
  ]);
  const open = issues.filter((i) => OPEN_ISSUE_STATUSES.includes(i.status));
  const recent = issues.filter((i) => i.createdAt >= since90);
  const resolved = issues.filter((i) => i.resolvedAt);
  const score = healthScore(asset, {
    openIssues: open.length,
    openCritical: open.filter((i) => i.priority === 'CRITICAL').length,
    recentIssues: recent.length,
  });
  const catCounts = {};
  for (const i of issues) catCounts[i.category] = (catCounts[i.category] || 0) + 1;
  const topCategory = Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0];
  return {
    health: score,
    healthLabel: healthLabel(score),
    openIssues: open.length,
    openHigh: open.filter((i) => ['HIGH', 'CRITICAL'].includes(i.priority)).length,
    totalIssues: issues.length,
    resolvedIssues: resolved.length,
    totalMaintenanceCost: Number(costAgg._sum.cost || 0),
    avgResolutionDays: resolved.length
      ? Math.round(
          (resolved.reduce((sum, i) => sum + (i.resolvedAt - i.createdAt), 0) /
            resolved.length /
            86400000) *
            10,
        ) / 10
      : null,
    repeatCategory:
      topCategory && topCategory[1] >= 2
        ? { category: topCategory[0], count: topCategory[1] }
        : null,
  };
}

export async function createAsset(actor, data) {
  await assertTechnician(data.assignedTechnicianId);

  // Custom code: reject duplicates with a friendly 409.
  // Generated code: retry a few times on the rare random collision.
  const attempts = data.code ? 1 : 5;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const code = data.code || generateCode(data.category, data.location);
    try {
      return await prisma.$transaction(async (tx) => {
        const asset = await tx.asset.create({
          data: { ...data, code, createdById: actor.id },
          include: withTechnician,
        });
        await recordHistory(tx, {
          assetId: asset.id,
          actor,
          action: 'ASSET_CREATED',
          details: `Asset registered with code ${asset.code}`,
        });
        return asset;
      });
    } catch (err) {
      if (err.code === 'P2002') {
        if (data.code) {
          throw ApiError.conflict(`Asset code ${data.code} already exists`);
        }
        continue;
      }
      throw err;
    }
  }
  throw ApiError.conflict('Could not generate a unique asset code, try again');
}

export async function updateAsset(actor, id, data) {
  const existing = await getAsset(id);
  if (data.assignedTechnicianId !== undefined) {
    await assertTechnician(data.assignedTechnicianId);
  }

  return prisma.$transaction(async (tx) => {
    const asset = await tx.asset.update({
      where: { id },
      data,
      include: withTechnician,
    });

    const changes = [];
    if (data.status && data.status !== existing.status) {
      changes.push(`status ${existing.status} → ${data.status}`);
    }
    if (data.location && data.location !== existing.location) {
      changes.push(`location ${existing.location} → ${data.location}`);
    }
    if (
      data.assignedTechnicianId !== undefined &&
      data.assignedTechnicianId !== existing.assignedTechnicianId
    ) {
      changes.push(
        asset.assignedTechnician
          ? `assigned to ${asset.assignedTechnician.name}`
          : 'technician unassigned',
      );
    }

    await recordHistory(tx, {
      assetId: id,
      actor,
      action: 'ASSET_UPDATED',
      details: changes.length
        ? `Updated: ${changes.join(', ')}`
        : 'Asset details updated',
    });
    return asset;
  });
}

// No hard delete: history must survive. Retiring keeps the public page
// readable (clearly marked Retired) and preserves the full record.
export async function retireAsset(actor, id) {
  const existing = await getAsset(id);
  if (existing.status === 'RETIRED') return existing;
  return updateAsset(actor, id, { status: 'RETIRED' });
}

export async function getAssetHistory(id) {
  await getAsset(id);
  return prisma.assetHistory.findMany({
    where: { assetId: id },
    orderBy: { createdAt: 'desc' },
  });
}

// Public view: safe fields ONLY. No serial number, notes, costs,
// technician identity, or internal history details ever leave here.
export async function getPublicAsset(publicId) {
  const asset = await prisma.asset.findUnique({
    where: { publicId },
    select: {
      publicId: true,
      code: true,
      name: true,
      category: true,
      location: true,
      status: true,
      condition: true,
      lastServiceDate: true,
      nextServiceDate: true,
      updatedAt: true,
      history: {
        select: { action: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 5,
      },
      _count: {
        select: {
          issues: {
            where: {
              status: {
                in: [
                  'REPORTED',
                  'ASSIGNED',
                  'INSPECTION_STARTED',
                  'MAINTENANCE_IN_PROGRESS',
                  'WAITING_FOR_PARTS',
                  'REOPENED',
                ],
              },
            },
          },
        },
      },
    },
  });
  if (!asset) throw ApiError.notFound('Asset not found');
  return asset;
}
