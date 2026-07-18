import type { PrismaClient } from '@pulseops/data-access/prisma';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}
