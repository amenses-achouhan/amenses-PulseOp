const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT
      tablename,
      indexname,
      indexdef
    FROM pg_indexes
    WHERE indexname IN (
      'invites_tenant_email_pending_idx',
      'tenants_slug_active_idx',
      'integrations_active_idx'
    );
  `);

  console.log(
    'PARTIAL_INDEX_RESULTS:',
    JSON.stringify(rows, null, 2)
  );

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});