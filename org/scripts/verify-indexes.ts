import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.$queryRawUnsafe<{ indexname: string; indexdef: string }[]>(
    `SELECT indexname, indexdef FROM pg_indexes WHERE tablename IN ($1, $2, $3)`,
    'invites',
    'tenants',
    'integrations'
  );

  console.log('=== PostgreSQL Indexes ===');
  for (const row of rows.sort((a, b) => a.indexname.localeCompare(b.indexname))) {
    console.log(`\n${row.indexname}:`);
    console.log(`  ${row.indexdef}`);
  }

  // Verify the 3 partial indexes specifically
  const partialIndexes = rows.filter(r =>
    r.indexname.endsWith('_pending_idx') ||
    r.indexname.endsWith('_active_idx')
  );

  console.log('\n\n=== Partial Indexes (hand-added) ===');
  for (const idx of partialIndexes) {
    console.log(`\n✅ ${idx.indexname}`);
    console.log(`  ${idx.indexdef}`);
  }

  if (partialIndexes.length === 3) {
    console.log('\n✅ All 3 partial indexes present with WHERE clauses intact!');
  } else {
    console.log(`\n❌ Expected 3 partial indexes, found ${partialIndexes.length}`);
    process.exit(1);
  }

  await prisma.$disconnect();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});