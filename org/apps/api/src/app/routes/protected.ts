import { FastifyInstance } from 'fastify';

export default async function (app: FastifyInstance) {
  app.get(
    '/protected',
    {
      preHandler: [app.authenticate],
    },
    async (request) => {
      return {
        message: 'Authenticated',
        user: request.user,
      };
    }
  );
}