/**
 * Global setup for E2E tests.
 *
 * Prerequisites:
 *   1. Docker PostgreSQL running: `docker compose -f infra/docker-compose.yml up -d postgres`
 *   2. E2E database created:       `createdb pulseops_e2e` (or use existing pulseops DB)
 *   3. Migrations applied:         `DATABASE_URL=... npx prisma migrate deploy`
 *
 * This setup skips if the database is not reachable (CI may pre-provision it).
 */

const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL || '';

async function globalSetup() {
  if (!E2E_DATABASE_URL) {
    console.log('[E2E] No E2E_DATABASE_URL set — skipping global setup.');
    console.log('[E2E] Ensure PostgreSQL is running and migrations are applied.');
    return;
  }

  try {
    // Dynamic import to avoid requiring Prisma in all environments
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient({ datasources: { db: { url: E2E_DATABASE_URL } } });

    // Verify connection
    await prisma.$connect();
    console.log('[E2E] Connected to test database.');

    // Clean all tables before test run (order matters for FK constraints)
    const tablenames = [
      'PasswordResetToken',
      'EmailVerificationToken',
      'Invitation',
      'Session',
      'OrganizationMember',
      'Team',
      'User',
      'Role',
      'WorkspaceSettings',
      'Organization',
    ];

    for (const table of tablenames) {
      try {
        await prisma.$executeRawUnsafe(`DELETE FROM "${table}" CASCADE`);
      } catch {
        // Table may not exist — skip
      }
    }

    console.log('[E2E] Test database cleaned.');
    await prisma.$disconnect();
  } catch (error) {
    console.warn('[E2E] Could not connect to test database — tests will likely fail.');
    console.warn('[E2E] Ensure PostgreSQL is running and E2E_DATABASE_URL is set.');
    console.warn(error instanceof Error ? error.message : error);
  }
}

export default globalSetup;
