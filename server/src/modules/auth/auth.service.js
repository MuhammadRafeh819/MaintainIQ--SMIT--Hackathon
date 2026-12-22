import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

const BCRYPT_COST = 12;
const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_DAYS = 7;
const INVITE_DAYS = 7;
// Concurrent-refresh grace window (see refresh() below).
const REFRESH_GRACE_MS = 15 * 1000;

// Real cost-12 hash of a throwaway password. Login compares against this
// when the email does not exist, so response time does not reveal
// whether an account exists (timing-attack protection).
const DUMMY_HASH =
  '$2b$12$R6lhkTcylXVBUf54uDOFVewYFNlfx2dDSYV3fXEAOKMu9tbfymrf.';

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

// Never return passwordHash or internal fields to the client.
export const safeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  speciality: user.speciality ?? null,
  phone: user.phone ?? null,
  notificationPrefs: user.notificationPrefs ?? {
    newJob: true,
    critical: true,
    serviceDue: false,
  },
  isActive: user.isActive,
  createdAt: user.createdAt,
});

function signAccessToken(user) {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    subject: user.id,
    expiresIn: ACCESS_TOKEN_TTL,
  });
}

async function issueRefreshToken(userId, tx = prisma) {
  const raw = randomBytes(48).toString('base64url');
  await tx.refreshToken.create({
    data: {
      tokenHash: sha256(raw),
      userId,
      expiresAt: daysFromNow(REFRESH_TOKEN_DAYS),
    },
  });
  return raw;
}

async function issueSession(user) {
  return {
    user: safeUser(user),
    accessToken: signAccessToken(user),
    refreshToken: await issueRefreshToken(user.id),
  };
}

export async function login(email, password) {
  const user = await prisma.user.findUnique({ where: { email } });

  const passwordOk = await bcrypt.compare(
    password,
    user?.passwordHash ?? DUMMY_HASH,
  );

  // One generic error: never reveal whether the email exists.
  if (!user || !passwordOk || !user.isActive) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  return issueSession(user);
}

export async function refresh(rawToken) {
  if (!rawToken) throw ApiError.unauthorized('Missing refresh token');

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: sha256(rawToken) },
    include: { user: true },
  });

  if (!stored) throw ApiError.unauthorized('Invalid refresh token');

  const sessionResponse = (refreshToken) => ({
    user: safeUser(stored.user),
    accessToken: signAccessToken(stored.user),
    refreshToken,
  });

  // Reuse of a revoked token long after rotation = possible theft:
  // kill every session. But a token revoked only moments ago is
  // almost certainly a concurrent refresh racing the rotation —
  // React StrictMode double-invoking the auth effect, or two tabs
  // refreshing at once with the same cookie. The first request
  // rotates and revokes; the second arrives with the now-revoked
  // token. Treating that as theft logged the user out on every
  // page load. So within a short grace window we issue a fresh
  // session instead of revoking everything. Trade-off: a stolen
  // token replayed within 15s of a legitimate rotation also gets a
  // session — bounded, and the window is far too short to exploit
  // without already holding the live cookie. Older reuse keeps the
  // full theft response.
  const handleRevoked = async (record) => {
    const revokedAgeMs = Date.now() - new Date(record.revokedAt).getTime();
    if (revokedAgeMs <= REFRESH_GRACE_MS) {
      if (record.expiresAt < new Date() || !stored.user.isActive) {
        throw ApiError.unauthorized('Session expired, please log in again');
      }
      return sessionResponse(await issueRefreshToken(stored.userId));
    }
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw ApiError.unauthorized('Session revoked, please log in again');
  };

  if (stored.revokedAt) return handleRevoked(stored);

  if (stored.expiresAt < new Date() || !stored.user.isActive) {
    throw ApiError.unauthorized('Session expired, please log in again');
  }

  // Rotation, atomic-ish: the conditional updateMany only succeeds
  // for the request that still sees revokedAt = null. A concurrent
  // request that loses the race gets count 0, re-reads the row, and
  // falls into the grace path above instead of revoking everything.
  const outcome = await prisma.$transaction(async (tx) => {
    const { count } = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) return { lostRace: true };
    return { refreshToken: await issueRefreshToken(stored.userId, tx) };
  });

  if (outcome.lostRace) {
    const reread = await prisma.refreshToken.findUnique({
      where: { id: stored.id },
    });
    if (!reread) throw ApiError.unauthorized('Invalid refresh token');
    if (reread.revokedAt) return handleRevoked(reread);
    throw ApiError.unauthorized('Session revoked, please log in again');
  }

  return sessionResponse(outcome.refreshToken);
}

export async function logout(rawToken) {
  if (!rawToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: sha256(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getMe(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive) throw ApiError.unauthorized('Account inactive');
  return safeUser(user);
}

export async function createInvite(adminId, { name, email, role, speciality }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw ApiError.conflict('A user with this email already exists');

  const raw = randomBytes(32).toString('base64url');

  await prisma.$transaction(async (tx) => {
    // A fresh invite invalidates older pending invites for this email.
    await tx.invite.updateMany({
      where: { email, acceptedAt: null },
      data: { expiresAt: new Date() },
    });
    await tx.invite.create({
      data: {
        name,
        email,
        role,
        speciality: speciality || null,
        tokenHash: sha256(raw),
        invitedById: adminId,
        expiresAt: daysFromNow(INVITE_DAYS),
      },
    });
  });

  // Shown to the admin once (email delivery comes in a later phase).
  return { invitePath: `/invite/${raw}`, email, role, expiresInDays: INVITE_DAYS };
}

export async function acceptInvite(token, password) {
  const invite = await prisma.invite.findUnique({
    where: { tokenHash: sha256(token) },
  });

  if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
    throw ApiError.badRequest('This invite is invalid or has expired');
  }

  const existing = await prisma.user.findUnique({
    where: { email: invite.email },
  });
  if (existing) throw ApiError.conflict('A user with this email already exists');

  const passwordHash = await hashPassword(password);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: invite.name,
        email: invite.email,
        role: invite.role,
        speciality: invite.speciality,
        passwordHash,
      },
    });
    await tx.invite.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date() },
    });
    return created;
  });

  return issueSession(user);
}

export async function listPendingInvites() {
  return prisma.invite.findMany({
    where: { acceptedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      speciality: true,
      expiresAt: true,
      createdAt: true,
    },
  });
}

export async function revokeInvite(id) {
  const invite = await prisma.invite.findUnique({ where: { id } });
  if (!invite || invite.acceptedAt) {
    throw ApiError.notFound('Pending invite not found');
  }
  await prisma.invite.delete({ where: { id } });
  return { revoked: true };
}

// ---------- Password reset ----------
// Token rules mirror invites: random 32 bytes, only the SHA-256 hash
// is stored, 1-hour expiry, single use, a fresh request invalidates
// older ones, and a successful reset revokes every session.

const RESET_TTL_MS = 60 * 60 * 1000;

async function createResetToken(userId) {
  const raw = randomBytes(32).toString('base64url');
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId, usedAt: null },
      data: { expiresAt: new Date() },
    });
    await tx.passwordResetToken.create({
      data: {
        userId,
        tokenHash: sha256(raw),
        expiresAt: new Date(Date.now() + RESET_TTL_MS),
      },
    });
  });
  return raw;
}

// Self-service: ALWAYS the same generic answer, whether or not the
// email exists (no account enumeration). The token itself is only
// ever delivered by email, never in the API response.
export async function forgotPassword(email) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (user && user.isActive) {
    const raw = await createResetToken(user.id);
    const { sendPasswordResetEmail } = await import('../../lib/mailer.js');
    await sendPasswordResetEmail(
      user.email,
      `${env.CLIENT_URL}/reset-password/${raw}`,
    ).catch(() => {});
  }
  return {
    message:
      'If an account exists for this email, a reset link has been sent.',
  };
}

// Admin-generated link (Users page) for when SMTP is not configured.
export async function adminResetLink(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw ApiError.notFound('User not found');
  const raw = await createResetToken(user.id);
  return { resetPath: `/reset-password/${raw}`, email: user.email, expiresInMinutes: 60 };
}

export async function resetPassword(token, newPassword) {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw ApiError.badRequest('This reset link is invalid or has expired');
  }
  if (!record.user.isActive) {
    throw ApiError.badRequest('This account is inactive');
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });
    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    // Every existing session dies with the old password.
    await tx.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
  return { message: 'Password updated. Please log in again.' };
}

export async function updateMe(userId, data) {
  const user = await prisma.user.update({ where: { id: userId }, data });
  return safeUser(user);
}

export async function mySummary(userId) {
  const since90 = new Date(Date.now() - 90 * 86400000);
  const [openJobs, resolved, reopened] = await Promise.all([
    prisma.issue.count({
      where: {
        assignedToId: userId,
        status: {
          in: [
            'REPORTED', 'ASSIGNED', 'INSPECTION_STARTED',
            'MAINTENANCE_IN_PROGRESS', 'WAITING_FOR_PARTS', 'REOPENED',
          ],
        },
      },
    }),
    prisma.issue.findMany({
      where: { assignedToId: userId, resolvedAt: { gte: since90 } },
      select: { createdAt: true, resolvedAt: true },
    }),
    prisma.assetHistory.count({
      where: {
        action: 'ISSUE_REOPENED',
        createdAt: { gte: since90 },
        issue: { assignedToId: userId },
      },
    }),
  ]);
  return {
    openJobs,
    resolved90: resolved.length,
    avgResolutionDays: resolved.length
      ? Math.round(
          (resolved.reduce((sum, i) => sum + (i.resolvedAt - i.createdAt), 0) /
            resolved.length /
            86400000) *
            10,
        ) / 10
      : null,
    reopenRate: resolved.length
      ? Math.round((reopened / resolved.length) * 100)
      : 0,
  };
}
