import { PrismaClient } from '@prisma/client';

// One Prisma client for the whole server (connection pooling lives here).
export const prisma = new PrismaClient();
