import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../utils/ApiError.js';

const recordInclude = {
  asset: { select: { id: true, code: true, name: true, location: true } },
  technician: { select: { id: true, name: true, email: true } },
  issue: { select: { id: true, issueNumber: true, title: true } },
};

const DEFAULT_SERVICE_INTERVAL_DAYS = 90;

// technicianId is nullable: null means the work was done by an
// external vendor (or recorded without naming a technician), never
// a person we invent. performedBy makes that explicit for display
// so the UI never has to guess or claim a name.
const withPerformedBy = (record) => ({
  ...record,
  performedBy: record.technician?.name ?? 'External vendor',
});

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

  // Schema already enforces this; repeat it here so the service is
  // safe no matter who calls it.
  if (data.nextServiceDate && data.nextServiceDate <= data.performedAt) {
    throw ApiError.badRequest(
      'Next service must be after the performed date',
      { nextServiceDate: 'Next service must be after the performed date' },
    );
  }

  // Recording service always moves the schedule forward: next date
  // as given, else performed + 90 days (any type — a corrective
  // repair must also clear a stale overdue next-service date).
  const nextServiceDate =
    data.nextServiceDate ||
    new Date(
      data.performedAt.getTime() +
        DEFAULT_SERVICE_INTERVAL_DAYS * 24 * 60 * 60 * 1000,
    );

  const record = await prisma.$transaction(async (tx) => {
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
        nextServiceDate,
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
  return withPerformedBy(record);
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
    records: records.map(withPerformedBy),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

// Preventive schedule: every non-retired asset that has a next
// service date (retired and no-date assets are excluded from every
// group and count, consistently). Classification is by
// nextServiceDate only, into mutually exclusive groups:
//   overdue  — next service before today
//   dueSoon  — today through +30 days
//   upcoming — more than 30 days out
// Summary counts are the group lengths, so counts and lists can
// never disagree.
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
        daysUntil < 0 ? 'OVERDUE' : daysUntil <= 30 ? 'DUE_SOON' : 'UPCOMING',
    };
  });

  const overdue = items.filter((i) => i.dueState === 'OVERDUE');
  const dueSoon = items.filter((i) => i.dueState === 'DUE_SOON');
  const upcoming = items.filter((i) => i.dueState === 'UPCOMING');

  return {
    items,
    overdue,
    dueSoon,
    upcoming,
    summary: {
      overdue: overdue.length,
      dueSoon: dueSoon.length,
      upcoming: upcoming.length,
      total: items.length,
    },
  };
}
