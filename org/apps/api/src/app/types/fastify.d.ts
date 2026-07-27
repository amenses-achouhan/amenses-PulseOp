import type { PrismaClient } from '@pulseops/data-access/prisma';
import type { Role } from '@prisma/client';
import '@fastify/jwt';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: {
      userId: string;
      tenantId: string;
      role: Role;
    };
    user: {
      userId: string;
      tenantId: string;
      role: Role;
    };
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }

  interface FastifyRequest {
    // We'll add auth-related types here later
  }
}