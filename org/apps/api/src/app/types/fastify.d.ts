import type { PrismaClient } from '@pulseops/data-access/prisma';
import type { RoleName } from '@prisma/client';

export type AuthContext = {
  userId: string;
  organizationId: string;
  memberId: string;
  role: RoleName;
  email: string;
};

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }

  interface FastifyRequest {
    auth?: AuthContext;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: {
      sub: string;
      organizationId: string;
      memberId: string;
      role: RoleName;
      email: string;
    };
    user: {
      sub: string;
      organizationId: string;
      memberId: string;
      role: RoleName;
      email: string;
    };
  }
}
