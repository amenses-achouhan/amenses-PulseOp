import { FastifyInstance } from 'fastify';
import { SessionService } from '@pulseops/auth';
import { SessionRepository } from '@pulseops/data-access';

const sessionService = new SessionService(new SessionRepository());

interface LogoutBody {
  refreshToken: string;
}

export default async function logoutRoutes(app: FastifyInstance) {
  app.post<{ Body: LogoutBody }>('/auth/logout', async (request, reply) => {
    const { refreshToken } = request.body;

    if (!refreshToken) {
      return reply.status(422).send({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'Refresh token is required',
        code: 'VALIDATION_ERROR',
      });
    }

    // Extract session ID from refresh token and revoke it
    const sessionId = refreshToken.split('.')[0];
    await sessionService.revokeSession(sessionId);

    return reply.status(200).send({
      message: 'Logged out successfully',
    });
  });
}