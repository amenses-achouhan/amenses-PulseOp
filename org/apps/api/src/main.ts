import 'dotenv/config';
import Fastify from 'fastify';
import { app } from './app/app';
import { env } from './app/config/env';

const host = env.HOST;
const port = env.PORT;

async function bootstrap() {
  if (env.NODE_ENV === 'production' && env.JWT_SECRET === 'dev-only-jwt-secret-change-me') {
    console.error('FATAL: JWT_SECRET must be changed from the default value in production.');
    process.exit(1);
  }

  const server = Fastify({ logger: true });

  await server.register(app);
  await server.listen({ port, host });
}

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
