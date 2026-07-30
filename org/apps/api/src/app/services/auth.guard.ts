import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { RoleName } from '@prisma/client';
import type { FastifyJWT } from '@fastify/jwt';
import { authCookieNames } from '../config/env';

const roleRank: Record<RoleName, number> = {
  OWNER: 5,
  ADMIN: 4,
  PROJECT_MANAGER: 3,
  TECH_LEAD: 2,
  DEVELOPER: 1,
};

export async function authenticate(
  app: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply
) {
  const token = request.cookies?.[authCookieNames.access];
  if (!token) {
    return reply.code(401).send({ error: 'Authentication required' });
  }

  try {
    const payload = await app.jwt.verify<FastifyJWT['payload']>(token);
    const member = await app.prisma.organizationMember.findFirst({
      where: {
        id: payload.memberId,
        userId: payload.sub,
        organizationId: payload.organizationId,
        status: 'ACTIVE',
        organization: { status: 'ACTIVE' },
        user: { status: 'ACTIVE' },
      },
      include: {
        role: true,
        user: true,
      },
    });

    if (!member) {
      return reply.code(401).send({ error: 'Session is no longer active' });
    }

    request.auth = {
      userId: member.userId,
      organizationId: member.organizationId,
      memberId: member.id,
      role: member.role.name,
      email: member.user.email,
    };
  } catch {
    return reply.code(401).send({ error: 'Invalid or expired token' });
  }
}

export function assertRole(
  request: FastifyRequest,
  reply: FastifyReply,
  allowed: RoleName[]
) {
  if (!request.auth) {
    reply.code(401).send({ error: 'Authentication required' });
    return false;
  }

  if (!allowed.includes(request.auth.role)) {
    reply.code(403).send({ error: 'You do not have access to this resource' });
    return false;
  }

  return true;
}

export function canInviteRole(inviterRole: RoleName, targetRole: RoleName) {
  if (inviterRole === 'OWNER') {
    return roleRank[targetRole] <= roleRank.OWNER;
  }

  if (inviterRole === 'ADMIN') {
    return roleRank[targetRole] < roleRank.ADMIN;
  }

  return false;
}
