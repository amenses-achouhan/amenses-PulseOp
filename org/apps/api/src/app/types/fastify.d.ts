import type { PrismaClient } from '@pulseops/data-access/prisma';
import type { Role } from '@prisma/client';
import '@fastify/jwt';
import type { FastifyReply, FastifyRequest } from 'fastify';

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

    authenticate: (
      request: FastifyRequest,
      reply: FastifyReply
    ) => Promise<void>;
  }
}