import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../utils/ApiError.js';

const recordInclude = {
  asset: { select: { id: true, code: true, name: true, location: true } },
  technician: { select: { id: true, name: true, email: true } },
  issue: { select: { id: true, issueNumber: true, title: true } },
};

const DEFAULT_SERVICE_INTERVAL_DAYS = 90;

export async function createMaintenance(actor, data) {
  const asset = await prisma.asset.findUnique({ where: { id: data.assetId } });
  if (!asset) throw ApiError.notFound('Asset not found');

  let issue = null;
  if (data.issueId) {
    issue = await prisma.issue.findUnique({ where: { id: data.issueId } });
    if (!issue || issue.assetId !== asset.id) {
      throw ApiError.badRequest('Issue does not belong to this asset', {
        issueId: 'Select an issue for this asset',
      });
    }
  }

  // Ownership: a technician records work on assets/issues assigned to
  // them; an admin can record for anyone.
  if (actor.role === 'TECHNICIAN') {
    const ownsAsset = asset.assignedTechnicianId === actor.id;
    const ownsIssue = issue?.assignedToId === actor.id;
    if (!ownsAsset && !ownsIssue) {
      throw ApiError.forbidden(
        'You can only record maintenance for assets or issues assigned to you',
      );
    }
  }

  const technicianId =
    actor.role === 'TECHNICIAN' ? actor.id : data.technicianId || null;
  if (technicianId) {
    const tech = await prisma.user.findUnique({ where: { id: technicianId } });
    if (!tech || tech.role !== 'TECHNICIAN' || !tech.isActive) {
      throw ApiError.badRequest('Technician must be an active technician', {
        technicianId: 'Select an active technician',
      });
    }
  }

  const actorUser = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { name: true },
  });

  // Preventive service moves the schedule forward.
  const nextServiceDate =
    data.nextServiceDate ||
    (data.type === 'PREVENTIVE'
      ? new Date(
          data.performedAt.getTime() +
            DEFAULT_SERVICE_INTERVAL_DAYS * 24 * 60 * 60 * 1000,
        )
      : null);

  return prisma.$transaction(async (tx) => {
    const record = await tx.maintenanceRecord.create({
      data: {
        assetId: asset.id,
        issueId: data.issueId,
        technicianId,
        type: data.type,
        title: data.title,
        description: data.description,
        partsUsed: data.partsUsed,
        cost: data.cost,
        performedAt: data.performedAt,
        nextServiceDate,
      },
      include: recordInclude,
    });

    await tx.asset.update({
      where: { id: asset.id },
      data: {
        lastServiceDate: data.performedAt,
        ...(nextServiceDate ? { nextServiceDate } : {}),
      },
    });

    await tx.assetHistory.create({
      data: {
        assetId: asset.id,
        issueId: data.issueId,
        actorId: actor.id,
        actorName: actorUser?.name ?? 'Unknown',
        action: 'MAINTENANCE_COMPLETED',
        details: `${data.type}: ${data.title}${
          data.partsUsed ? ` (parts: ${data.partsUsed})` : ''
        }`,
      },
    });

    return record;
  });
}

export async function listMaintenance(query) {
  const where = {};
  if (query.assetId) where.assetId = query.assetId;
  if (query.technicianId) where.technicianId = query.technicianId;

  const [total, records] = await Promise.all([
    prisma.maintenanceRecord.count({ where }),
    prisma.maintenanceRecord.findMany({
      where,
      orderBy: { performedAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: recordInclude,
    }),
  ]);

  return {
    records,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

// Preventive schedule: every active asset with a service date,
// overdue first, with due-state computed server-side.
export async function getSchedule() {
  const assets = await prisma.asset.findMany({
    where: { status: { not: 'RETIRED' }, nextServiceDate: { not: null } },
    orderBy: { nextServiceDate: 'asc' },
    select: {
      id: true,
      publicId: true,
      code: true,
      name: true,
      category: true,
      location: true,
      status: true,
      condition: true,
      lastServiceDate: true,
      nextServiceDate: true,
      assignedTechnician: { select: { id: true, name: true } },
    },
  });

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const dayMs = 24 * 60 * 60 * 1000;

  const items = assets.map((asset) => {
    const daysUntil = Math.round(
      (new Date(asset.nextServiceDate) - today) / dayMs,
    );
    return {
      ...asset,
      daysUntil,
      dueState:
        daysUntil < 0 ? 'OVERDUE' : daysUntil <= 7 ? 'DUE_SOON' : 'UPCOMING',
    };
  });

  return {
    items,
    summary: {
      overdue: items.filter((i) => i.dueState === 'OVERDUE').length,
      dueSoon: items.filter((i) => i.dueState === 'DUE_SOON').length,
      upcoming: items.filter((i) => i.dueState === 'UPCOMING').length,
    },
  };
}
