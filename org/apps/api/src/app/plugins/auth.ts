import fp from 'fastify-plugin';
import { FastifyReply, FastifyRequest } from 'fastify';

export default fp(async function (fastify) {
  fastify.decorate(
    'authenticate',
    async function (request: FastifyRequest, reply: FastifyReply) {
      try {
        await request.jwtVerify();
      } catch {
        return reply.unauthorized('Invalid or expired token');
      }
    }
  );
});