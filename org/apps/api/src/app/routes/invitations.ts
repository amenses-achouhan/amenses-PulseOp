import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AuthService } from '../services/auth.service';
import { errorResponse } from '../utils/errors';

const tokenParamsSchema = z.object({
  token: z.string().min(16),
});

export default async function invitationRoutes(app: FastifyInstance) {
  const authService = new AuthService(app.prisma);

  app.get('/invitations/:token', async (request, reply) => {
    try {
      const params = tokenParamsSchema.parse(request.params);
      return await authService.getInvitation(params.token);
    } catch (error) {
      return reply.code(400).send(errorResponse(error));
    }
  });
}
