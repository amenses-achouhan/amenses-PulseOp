import fp from 'fastify-plugin';
import { FastifyPluginAsync } from 'fastify';
import { PrismaClient } from '@prisma/client';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

const prismaPlugin: FastifyPluginAsync = async (fastify) => {
  // Prevent re-decorating if tests have already decorated fastify.prisma
  if (!fastify.hasDecorator('prisma')) {
    const prisma = new PrismaClient();

    try {
      await prisma.$connect();
    } catch (err) {
      fastify.log.error(err, 'Failed to connect Prisma client');
    }

    fastify.decorate('prisma', prisma);
  }

  // Safely handle disconnect during Fastify server closure
  fastify.addHook('onClose', async (server) => {
    try {
      if (server.prisma && typeof server.prisma.$disconnect === 'function') {
        await server.prisma.$disconnect();
      }
    } catch (err) {
      server.log.error(err, 'Error disconnecting Prisma client');
    }
  });
};

export default fp(prismaPlugin);