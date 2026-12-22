import { prisma } from '../../lib/prisma.js';

// Singleton settings row (id=1), created by migration; upsert keeps
// this safe even if the row was never seeded.
export async function getSettings() {
  return prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

export async function updateSettings(data) {
  await getSettings();
  return prisma.settings.update({ where: { id: 1 }, data });
}
