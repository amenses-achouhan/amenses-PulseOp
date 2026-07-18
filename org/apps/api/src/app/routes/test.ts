import { FastifyInstance } from 'fastify';
import { testQueue } from '@pulseops/queues';

export default async function (app: FastifyInstance) {
  app.get('/queue/test', async () => {
    await testQueue.add('test', {
      hello: 'world',
    });

    return {
      queued: true,
    };
  });
}