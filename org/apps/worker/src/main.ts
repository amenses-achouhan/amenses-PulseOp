import 'dotenv/config';
import { prisma } from '@pulseops/data-access/prisma';
import { Worker } from 'bullmq';
import { workerConnection} from '@pulseops/queues';



async function shutdown(signal: string) {
  console.info(`Worker received ${signal}; disconnecting Prisma.`);
  await prisma.$disconnect();
  process.exit(0);
}

async function bootstrap() {
  // Infrastructure verification: shared Prisma client resolves correctly
  const count = await prisma.user.count();
  console.info(`Database connection successful. Users in DB: ${count}`);

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch(async (error) => {
  console.error('Worker database connection failed.', error);
  await prisma.$disconnect();
  process.exit(1);
});

console.log(process.env.REDIS_URL);




new Worker(
  'test-queue',
  async (job) => {
    console.log(job.data);
  },
  {
    connection: workerConnection,
  }
);