import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { RoleName } from '@prisma/client';
import { AuthService } from '../services/auth.service';
import {
  assertRole,
  authenticate,
  canInviteRole,
} from '../services/auth.guard';
import { errorResponse } from '../utils/errors';

const organizationParamsSchema = z.object({
  id: z.string().min(1),
});

const inviteSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email(),
  role: z.enum(['OWNER', 'ADMIN', 'PROJECT_MANAGER', 'TECH_LEAD', 'DEVELOPER']),
  teamId: z.string().min(1).optional(),
});

const resendParamsSchema = z.object({
  id: z.string().min(1),
  invitationId: z.string().min(1),
});



export default async function organizationRoutes(app: FastifyInstance) {
  const authService = new AuthService(app.prisma);

  app.get(
    '/organizations/:id/members',
    { preHandler: (request, reply) => authenticate(app, request, reply) },
    async (request, reply) => {
      const params = organizationParamsSchema.parse(request.params);
      if (!request.auth || request.auth.organizationId !== params.id) {
        return reply.code(403).send({ error: 'Organization access denied' });
      }

      // Role-based field visibility
      const role = request.auth.role;
      const userSelect =
        role === 'OWNER' || role === 'ADMIN'
          ? { id: true, name: true, email: true, status: true, mustChangePassword: true }
          : role === 'PROJECT_MANAGER' || role === 'TECH_LEAD'
            ? { id: true, name: true, email: true }
            : { id: true, name: true };

      return app.prisma.organizationMember.findMany({
        where: { organizationId: params.id },
        include: {
          user: { select: userSelect },
          role: { select: { id: true, name: true } },
          team: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    }
  );

  app.post(
    '/organizations/:id/invitations',
    { preHandler: (request, reply) => authenticate(app, request, reply) },
    async (request, reply) => {
      try {
        const params = organizationParamsSchema.parse(request.params);
        const body = inviteSchema.parse(request.body);

        if (!request.auth || request.auth.organizationId !== params.id) {
          return reply.code(403).send({ error: 'Organization access denied' });
        }
        if (!assertRole(request, reply, ['OWNER', 'ADMIN'])) {
          return;
        }
        if (!canInviteRole(request.auth.role, body.role as RoleName)) {
          return reply
            .code(403)
            .send({ error: 'You cannot invite a user with that role' });
        }

        const result = await authService.createInvitation({
          organizationId: params.id,
          createdBy: request.auth.userId,
          name: body.name,
          email: body.email,
          role: body.role as RoleName,
          teamId: body.teamId,
        });

        return reply.code(201).send(result);
      } catch (error) {
        return reply.code(400).send(errorResponse(error));
      }
    }
  );

  app.post(
    '/organizations/:id/invitations/:invitationId/resend',
    { preHandler: (request, reply) => authenticate(app, request, reply) },
    async (request, reply) => {
      try {
        const params = resendParamsSchema.parse(request.params);
        if (!request.auth || request.auth.organizationId !== params.id) {
          return reply.code(403).send({ error: 'Organization access denied' });
        }
        if (!assertRole(request, reply, ['OWNER', 'ADMIN'])) {
          return;
        }

        return await authService.resendInvitation(
          params.invitationId,
          params.id
        );
      } catch (error) {
        return reply.code(400).send(errorResponse(error));
      }
    }
  );
}
