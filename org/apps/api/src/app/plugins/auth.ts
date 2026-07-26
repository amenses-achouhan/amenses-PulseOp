import fp from 'fastify-plugin';
import { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { verifyAccessToken } from '@pulseops/auth';

declare module 'fastify' {
  interface FastifyRequest {
    user?: { id: string; email: string; role: string };
    tenantId?: string;
    sessionId?: string;
  }
}

const PUBLIC_ROUTES = ['/', '/auth/signup', '/auth/login', '/auth/refresh', '/health'];

const authPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.decorateRequest('user', undefined);
  fastify.decorateRequest('tenantId', undefined);
  fastify.decorateRequest('sessionId', undefined);

  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    // Skip auth for public routes
    if (PUBLIC_ROUTES.includes(request.url)) {
      return;
    }

    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Missing or invalid Authorization header',
        code: 'MISSING_TOKEN',
      });
    }

    const token = authHeader.slice(7);

    try {
      const decoded = verifyAccessToken(token);

      request.user = { id: decoded.sub, email: decoded.email, role: decoded.role };
      request.tenantId = decoded.tid;
      request.sessionId = decoded.sid;
    } catch (err: unknown) {
      const authErr = err as { code?: string; message?: string };
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: authErr.message || 'Token validation failed',
        code: authErr.code || 'TOKEN_INVALID',
      });
    }
  });
};

export default fp(authPlugin);