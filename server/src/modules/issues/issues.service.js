import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { ISSUE_TRANSITIONS, OPEN_ISSUE_STATUSES } from './issues.constants.js';
import { triageSchema, triageIssue as runTriage } from '../ai/triage.service.js';

const issueInclude = {
  asset: {
    select: { id: true, publicId: true, code: true, name: true, location: true, status: true },
  },
  assignedTo: { select: { id: true, name: true, email: true, role: true } },
};

async function nextIssueNumber(tx) {
  const year = new Date().getFullYear();
  const count = await tx.issue.count({
    where: { issueNumber: { startsWith: `ISS-${year}-` } },
  });
  return `ISS-${year}-${String(count + 1).padStart(4, '0')}`;
}

export async function reportIssue(publicId, data, evidenceUrls) {
  const asset = await prisma.asset.findUnique({ where: { publicId } });
  if (!asset) throw ApiError.notFound('Asset not found');
  if (asset.status === 'RETIRED') {
    throw ApiError.badRequest(
      'This asset is retired and no longer accepts reports',
    );
  }

  const duplicate = await prisma.issue.findFirst({
    where: {
      assetId: asset.id,
      category: data.category,
      status: { in: OPEN_ISSUE_STATUSES },
    },
    orderBy: { createdAt: 'desc' },
    select: { issueNumber: true },
  });

  const issue = await prisma.$transaction(async (tx) => {
    const created = await tx.issue.create({
      data: {
        issueNumber: await nextIssueNumber(tx),
        assetId: asset.id,
        title: data.title,
        description: data.description,
        category: data.category,
        priority: data.severity,
        reporterName: data.reporterName,
        reporterContact: data.reporterContact,
        evidenceUrls,
        ...aiFields(data.aiSuggestion),
      },
      include: issueInclude,
    });

    // Operational asset with a fresh report is no longer "all good".
    if (asset.status === 'OPERATIONAL') {
      await tx.asset.update({
        where: { id: asset.id },
        data: { status: 'ISSUE_REPORTED' },
      });
    }

    await tx.assetHistory.create({
      data: {
        assetId: asset.id,
        issueId: created.id,
        actorName: data.reporterName || 'Public Reporter',
        action: 'ISSUE_REPORTED',
        details: `${created.issueNumber}: ${data.title}`,
      },
    });

    return created;
  });

  return {
    issue,
    possibleDuplicateOf: duplicate?.issueNumber ?? null,
  };
}

export async function trackIssue(issueNumber) {
  const issue = await prisma.issue.findUnique({
    where: { issueNumber },
    select: {
      issueNumber: true,
      title: true,
      category: true,
      priority: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      resolvedAt: true,
      asset: {
        select: { publicId: true, code: true, name: true, location: true },
      },
      history: {
        select: { action: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!issue) throw ApiError.notFound('Issue not found');
  return issue;
}

export async function listIssues(query) {
  const where = {};
  if (query.status) where.status = query.status;
  if (query.category) where.category = query.category;
  if (query.priority) where.priority = query.priority;
  if (query.assetId) where.assetId = query.assetId;
  if (query.assignedToId) where.assignedToId = query.assignedToId;
  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { issueNumber: { contains: query.search, mode: 'insensitive' } },
      { asset: { name: { contains: query.search, mode: 'insensitive' } } },
      { asset: { code: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  const [total, issues] = await Promise.all([
    prisma.issue.count({ where }),
    prisma.issue.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: issueInclude,
    }),
  ]);

  return {
    issues,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getIssue(id) {
  const issue = await prisma.issue.findUnique({
    where: { id },
    include: {
      ...issueInclude,
      history: { orderBy: { createdAt: 'desc' } },
    },
  });
  if (!issue) throw ApiError.notFound('Issue not found');
  return issue;
}

// ---------- Phase 5: workflow ----------


const TECHNICIAN_TARGETS = [
  'INSPECTION_STARTED',
  'MAINTENANCE_IN_PROGRESS',
  'WAITING_FOR_PARTS',
  'RESOLVED',
];

async function actorName(actorId) {
  const user = await prisma.user.findUnique({
    where: { id: actorId },
    select: { name: true },
  });
  return user?.name ?? 'Unknown';
}

async function syncAssetStatus(tx, assetId, issueStatus, excludeIssueId) {
  const asset = await tx.asset.findUnique({ where: { id: assetId } });
  if (!asset || asset.status === 'RETIRED' || asset.status === 'OUT_OF_SERVICE') {
    return;
  }
  let next = null;
  if (issueStatus === 'INSPECTION_STARTED') next = 'UNDER_INSPECTION';
  else if (
    issueStatus === 'MAINTENANCE_IN_PROGRESS' ||
    issueStatus === 'WAITING_FOR_PARTS'
  )
    next = 'UNDER_MAINTENANCE';
  else if (issueStatus === 'REOPENED' || issueStatus === 'REPORTED')
    next = 'ISSUE_REPORTED';
  else if (issueStatus === 'RESOLVED' || issueStatus === 'CLOSED') {
    const otherOpen = await tx.issue.count({
      where: {
        assetId,
        id: { not: excludeIssueId },
        status: { in: OPEN_ISSUE_STATUSES },
      },
    });
    next = otherOpen > 0 ? 'ISSUE_REPORTED' : 'OPERATIONAL';
  }
  if (next && next !== asset.status) {
    await tx.asset.update({ where: { id: assetId }, data: { status: next } });
  }
}

export async function assignIssue(actor, id, assignedToId) {
  const issue = await getIssue(id);
  if (['RESOLVED', 'CLOSED'].includes(issue.status)) {
    throw ApiError.badRequest('Resolved or closed issues cannot be assigned');
  }
  let technician = null;
  if (assignedToId) {
    technician = await prisma.user.findUnique({ where: { id: assignedToId } });
    if (!technician || technician.role !== 'TECHNICIAN' || !technician.isActive) {
      throw ApiError.badRequest('Assignee must be an active technician', {
        assignedToId: 'Select an active technician',
      });
    }
  }

  const name = await actorName(actor.id);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.issue.update({
      where: { id },
      data: {
        assignedToId,
        status:
          assignedToId && ['REPORTED', 'REOPENED'].includes(issue.status)
            ? 'ASSIGNED'
            : !assignedToId && issue.status === 'ASSIGNED'
              ? 'REPORTED'
              : issue.status,
      },
      include: issueInclude,
    });
    await tx.assetHistory.create({
      data: {
        assetId: issue.assetId,
        issueId: id,
        actorId: actor.id,
        actorName: name,
        action: assignedToId ? 'ISSUE_ASSIGNED' : 'ISSUE_UNASSIGNED',
        details: assignedToId
          ? `${issue.issueNumber} assigned to ${technician.name}`
          : `${issue.issueNumber} unassigned`,
      },
    });
    return updated;
  });
}

export async function transitionIssue(actor, id, { status, note, resolutionNotes }) {
  const issue = await getIssue(id);

  const allowed = ISSUE_TRANSITIONS[issue.status] || [];
  if (!allowed.includes(status)) {
    throw ApiError.badRequest(
      `Cannot move from ${issue.status} to ${status}. Allowed: ${allowed.join(', ') || 'none'}`,
    );
  }

  // Authorization: admin can do any valid transition; a technician can
  // only work their own assigned issue, and cannot close/reopen.
  if (actor.role === 'TECHNICIAN') {
    if (issue.assignedToId !== actor.id) {
      throw ApiError.forbidden('This issue is not assigned to you');
    }
    if (!TECHNICIAN_TARGETS.includes(status)) {
      throw ApiError.forbidden('Technicians cannot perform this transition');
    }
  }

  if (status === 'RESOLVED' && !resolutionNotes) {
    throw ApiError.badRequest('Resolution notes are required', {
      resolutionNotes: 'Describe what was done to fix it',
    });
  }

  const name = await actorName(actor.id);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.issue.update({
      where: { id },
      data: {
        status,
        resolutionNotes:
          status === 'RESOLVED' ? resolutionNotes : issue.resolutionNotes,
        resolvedAt: status === 'RESOLVED' ? new Date() : issue.resolvedAt,
        closedAt: status === 'CLOSED' ? new Date() : issue.closedAt,
      },
      include: issueInclude,
    });
    await syncAssetStatus(tx, issue.assetId, status, id);
    await tx.assetHistory.create({
      data: {
        assetId: issue.assetId,
        issueId: id,
        actorId: actor.id,
        actorName: name,
        action: `ISSUE_${status}`,
        details:
          status === 'RESOLVED'
            ? `${issue.issueNumber} resolved: ${resolutionNotes}`
            : note
              ? `${issue.issueNumber}: ${note}`
              : `${issue.issueNumber} moved to ${status}`,
      },
    });
    return updated;
  });
}

export async function triageIssue(actor, id, data) {
  const issue = await getIssue(id);
  const name = await actorName(actor.id);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.issue.update({
      where: { id },
      data,
      include: issueInclude,
    });
    const changes = [];
    if (data.priority && data.priority !== issue.priority)
      changes.push(`priority ${issue.priority} → ${data.priority}`);
    if (data.category && data.category !== issue.category)
      changes.push(`category ${issue.category} → ${data.category}`);
    if (changes.length) {
      await tx.assetHistory.create({
        data: {
          assetId: issue.assetId,
          issueId: id,
          actorId: actor.id,
          actorName: name,
          action: 'ISSUE_TRIAGED',
          details: `${issue.issueNumber}: ${changes.join(', ')}`,
        },
      });
    }
    return updated;
  });
}

export async function myWork(userId) {
  const issues = await prisma.issue.findMany({
    where: { assignedToId: userId, status: { in: OPEN_ISSUE_STATUSES } },
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    include: issueInclude,
  });
  const counts = {};
  for (const issue of issues) {
    counts[issue.status] = (counts[issue.status] || 0) + 1;
  }
  return { issues, counts, total: issues.length };
}


function aiFields(suggestion) {
  const parsed = triageSchema.safeParse(suggestion);
  if (!parsed.success) return {};
  return {
    aiCategory: parsed.data.category,
    aiPriority: parsed.data.priority,
    aiSummary: parsed.data.summary,
    aiPossibleCauses: parsed.data.possibleCauses,
    aiSafetyWarning: parsed.data.safetyWarning,
  };
}

// Admin re-runs triage on an existing issue (e.g. after attaching an
// AI key, or when the report was unclear).
export async function rerunAiTriage(actor, id) {
  const issue = await getIssue(id);
  const asset = await prisma.asset.findUnique({ where: { id: issue.assetId } });
  const suggestion = await runTriage({
    asset,
    category: issue.category,
    title: issue.title,
    description: issue.description,
    severity: issue.priority,
  });
  const name = await actorName(actor.id);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.issue.update({
      where: { id },
      data: aiFields(suggestion),
      include: issueInclude,
    });
    await tx.assetHistory.create({
      data: {
        assetId: issue.assetId,
        issueId: id,
        actorId: actor.id,
        actorName: name,
        action: 'AI_TRIAGE_RUN',
        details: `${issue.issueNumber}: AI suggests ${suggestion.category} / ${suggestion.priority} (${suggestion.source})`,
      },
    });
    return { issue: updated, suggestion };
  });
}
