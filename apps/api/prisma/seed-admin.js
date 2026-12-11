// Creates the admin account on a fresh database (the container runs this
// when RUN_DB_SEED=true). The password comes from ADMIN_PASSWORD and is
// never hard-coded: this repository is public.
//
// An existing admin keeps their password unless ADMIN_RESET_PASSWORD=true,
// so a redeploy can never quietly reset it.
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

async function main() {
  const email = (process.env.ADMIN_EMAIL || 'admin@steeze.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const resetPassword = process.env.ADMIN_RESET_PASSWORD === 'true';

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({ where: { email } });

    if (existing && !resetPassword) {
      if (existing.role !== 'ADMIN') {
        await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
      }
      console.log(`Admin ${email} already exists; password left unchanged`);
      return;
    }

    if (!password || password.length < 12) {
      console.log(
        'Admin seed skipped: set ADMIN_PASSWORD (12+ characters) to create the admin account',
      );
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.upsert({
      where: { email },
      update: { role: 'ADMIN', passwordHash, tokenVersion: { increment: 1 } },
      create: {
        email,
        passwordHash,
        firstName: 'Admin',
        lastName: 'User',
        role: 'ADMIN',
        isEmailVerified: true,
        isActive: true,
      },
    });
    console.log(`Admin ${email} ready`);
  } finally {
    await prisma.$disconnect();
  }
}

main();
