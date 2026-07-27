import path from 'path';
import type { FastifyInstance } from 'fastify';
import AutoLoad from '@fastify/autoload';

import type { FastifyPluginOptions } from 'fastify';

export type AppOptions = FastifyPluginOptions;

export async function app(fastify: FastifyInstance, opts: AppOptions) {
  await fastify.register(AutoLoad, {
    dir: path.join(__dirname, 'plugins'),
    options: { ...opts },
  });

  await fastify.register(AutoLoad, {
    dir: path.join(__dirname, 'routes'),
    options: { ...opts },
  });
}
