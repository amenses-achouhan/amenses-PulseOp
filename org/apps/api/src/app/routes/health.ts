import type { FastifyInstance } from 'fastify';
// import { redis } from '@pulseops/data-access/redis';
// import { prisma } from '@pulseops/data-access/prisma';
import { prisma } from '@pulseops/data-access';

export default async function healthRoutes(app: FastifyInstance) {
  /**
   * Infrastructure verification endpoint.
   * Executes SELECT 1 to confirm the database connection is alive.
   * Returns { status: 'ok' } on success.
   */
  app.get('/health', async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
    //   await redis.ping();
      return reply.send({ status: 'ok' });
    } catch {
      return reply.code(503).send({ status: 'error' });
    }
  });
}
