import { PrismaClient } from '@prisma/client';

// One Prisma client for the whole server (connection pooling lives here).
// Cached on globalThis so warm serverless invocations (and dev reloads)
// reuse the same client instead of opening new connections each time.
// On Vercel, DATABASE_URL must be the Neon *pooled* string
// (-pooler host, pgbouncer=true, connection_limit=1) — see docs/DEPLOY.md.
export const prisma = globalThis.__maintainiqPrisma ?? new PrismaClient();
globalThis.__maintainiqPrisma = prisma;
