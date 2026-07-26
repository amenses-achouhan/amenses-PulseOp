import type { FastifyInstance } from 'fastify';
// import { prisma } from '@pulseops/data-access/prisma';
import { prisma } from '@pulseops/data-access';

export default async function rootRoutes(fastify: FastifyInstance) {
  // Root info endpoint (not conflicting with health.ts prefix)
  fastify.get('/', async function () {
    const dbOk = await prisma
      .$queryRaw`SELECT 1`
      .then(() => true)
      .catch(() => false);

    return {
      name: 'PulseOps API',
      status: 'running',
      database: dbOk ? 'connected' : 'disconnected',
    };
  });
}
