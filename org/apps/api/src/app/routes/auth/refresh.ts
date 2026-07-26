import { FastifyInstance } from 'fastify';
import { signAccessToken } from '@pulseops/auth';
import { SessionService } from '@pulseops/auth';
import { SessionRepository } from '@pulseops/data-access';
import { prisma } from '@pulseops/data-access';

const sessionService = new SessionService(new SessionRepository());

interface RefreshBody {
  refreshToken: string;
}

export default async function refreshRoutes(app: FastifyInstance) {
  app.post<{ Body: RefreshBody }>('/auth/refresh', async (request, reply) => {
    const { refreshToken } = request.body;

    if (!refreshToken) {
      return reply.status(422).send({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'Refresh token is required',
        code: 'VALIDATION_ERROR',
      });
    }

    // Rotate the session (fetches old session, validates, generates new secret)
    const { newRefreshToken } = await sessionService.rotateSession(refreshToken);

    // Parse the session ID from the new refresh token to look up session metadata
    const sessionId = newRefreshToken.split('.')[0];
    const session = await prisma.session.findUnique({ where: { id: sessionId } });

    if (!session) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Session not found',
        code: 'SESSION_NOT_FOUND',
      });
    }

    // Get user info
    const user = await prisma.user.findUnique({ where: { id: session.userId } });
    if (!user) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'User not found',
        code: 'USER_NOT_FOUND',
      });
    }

    // Get membership for tenant + role
    const membership = await prisma.tenantUser.findFirst({
      where: { userId: user.id, tenantId: session.tenantId },
    });

    if (!membership) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'No tenant membership found',
        code: 'MEMBERSHIP_NOT_FOUND',
      });
    }

    // Issue new access token
    const accessToken = signAccessToken({
      sub: user.id,
      tid: session.tenantId,
      sid: sessionId,
      role: membership.role,
      email: user.email,
    });

    return reply.status(200).send({
      accessToken,
      refreshToken: newRefreshToken,
    });
  });
}