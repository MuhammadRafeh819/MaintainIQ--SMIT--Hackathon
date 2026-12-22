import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Seeds the first admin (invite-only system needs a starting point) and a
// demo technician for role testing. Credentials come from .env with dev
// defaults — change them before any real deployment.
async function upsertUser({ name, email, password, role, speciality }) {
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: { name, role, speciality, isActive: true },
    create: { name, email, passwordHash, role, speciality },
  });
  console.log(`Seeded ${role}: ${user.email}`);
}

async function seedAssets(adminEmail, techEmail) {
  const admin = await prisma.user.findUnique({ where: { email: adminEmail } });
  const tech = await prisma.user.findUnique({ where: { email: techEmail } });
  const day = 24 * 60 * 60 * 1000;

  const demo = [
    {
      code: 'ITEQ-RM12-1042',
      name: 'Classroom Projector 01',
      category: 'IT Equipment',
      location: 'Room 12',
      model: 'Epson EB-X49',
      status: 'OPERATIONAL',
      condition: 'GOOD',
      assignedTechnicianId: tech?.id,
      lastServiceDate: new Date(Date.now() - 20 * day),
      nextServiceDate: new Date(Date.now() + 40 * day),
    },
    {
      code: 'HVAC-LAB2-2210',
      name: 'Split AC — Lab 2',
      category: 'HVAC',
      location: 'Lab 2',
      model: 'Dawlence 1.5 Ton',
      status: 'ISSUE_REPORTED',
      condition: 'FAIR',
      assignedTechnicianId: tech?.id,
      lastServiceDate: new Date(Date.now() - 80 * day),
      nextServiceDate: new Date(Date.now() - 5 * day),
    },
    {
      code: 'PLUM-BASE-0875',
      name: 'Water Pump',
      category: 'Plumbing',
      location: 'Basement',
      status: 'OPERATIONAL',
      condition: 'GOOD',
      lastServiceDate: new Date(Date.now() - 10 * day),
      nextServiceDate: new Date(Date.now() + 80 * day),
    },
    {
      code: 'MACH-YARD-3301',
      name: 'Generator 50kVA',
      category: 'Machinery',
      location: 'Yard',
      status: 'UNDER_MAINTENANCE',
      condition: 'POOR',
      assignedTechnicianId: tech?.id,
      lastServiceDate: new Date(Date.now() - 120 * day),
      nextServiceDate: new Date(Date.now() + 7 * day),
    },
  ];

  for (const data of demo) {
    const asset = await prisma.asset.upsert({
      where: { code: data.code },
      update: {},
      create: { ...data, createdById: admin?.id },
    });
    // Every seeded asset gets its ASSET_CREATED history row, even if
    // it already has later history (idempotent on re-seed).
    const existing = await prisma.assetHistory.count({
      where: { assetId: asset.id, action: 'ASSET_CREATED' },
    });
    if (existing === 0) {
      await prisma.assetHistory.create({
        data: {
          assetId: asset.id,
          actorId: admin?.id,
          actorName: admin?.name ?? 'System',
          action: 'ASSET_CREATED',
          details: `Asset registered with code ${asset.code}`,
        },
      });
    }
    console.log(`Seeded asset: ${asset.code} ${asset.name}`);
  }
}

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@maintainiq.local';
  const techEmail = process.env.SEED_TECH_EMAIL || 'tech@maintainiq.local';
  await upsertUser({
    name: 'Muhammad Rafeh',
    email: adminEmail,
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345',
    role: 'ADMIN',
  });
  await upsertUser({
    name: 'Demo Technician',
    email: techEmail,
    password: process.env.SEED_TECH_PASSWORD || 'Tech@12345',
    role: 'TECHNICIAN',
    speciality: 'General',
  });
  await seedAssets(adminEmail, techEmail);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
