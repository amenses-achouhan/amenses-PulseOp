import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  assertRole,
  authenticate,
} from '../services/auth.guard';
import { TeamService } from '../services/team.service';
import { errorResponse } from '../utils/errors';

const createTeamSchema = z.object({
  name: z.string().min(2).max(100),
});

const teamParamsSchema = z.object({
  id: z.string().min(1),
});

export default async function teamRoutes(app: FastifyInstance) {
  const teamService = new TeamService(app.prisma);

  app.post(
    '/teams',
    { preHandler: (request, reply) => authenticate(app, request, reply) },
    async (request, reply) => {
      try {
        if (!assertRole(request, reply, ['OWNER', 'ADMIN'])) {
          return;
        }

        const body = createTeamSchema.parse(request.body);
        return await teamService.createTeam(
          request.auth!.organizationId,
          body.name
        );
      } catch (error) {
        return reply.code(400).send(errorResponse(error));
      }
    }
  );

  app.get(
    '/teams',
    { preHandler: (request, reply) => authenticate(app, request, reply) },
    async (request, reply) => {
      try {
        return await teamService.listTeams(request.auth!.organizationId);
      } catch (error) {
        return reply.code(400).send(errorResponse(error));
      }
    }
  );

  app.get(
    '/teams/:id',
    { preHandler: (request, reply) => authenticate(app, request, reply) },
    async (request, reply) => {
      try {
        const params = teamParamsSchema.parse(request.params);
        return await teamService.getTeam(
          params.id,
          request.auth!.organizationId
        );
      } catch (error) {
        const isNotFound =
          error instanceof Error && error.message === 'Team not found';
        return reply
          .code(isNotFound ? 404 : 400)
          .send(errorResponse(error));
      }
    }
  );

  app.delete(
    '/teams/:id',
    { preHandler: (request, reply) => authenticate(app, request, reply) },
    async (request, reply) => {
      try {
        if (!assertRole(request, reply, ['OWNER', 'ADMIN'])) {
          return;
        }

        const params = teamParamsSchema.parse(request.params);
        return await teamService.deleteTeam(
          params.id,
          request.auth!.organizationId
        );
      } catch (error) {
        const isNotFound =
          error instanceof Error && error.message === 'Team not found';
        return reply
          .code(isNotFound ? 404 : 400)
          .send(errorResponse(error));
      }
    }
  );
}
