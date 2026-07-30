import 'dotenv/config';
import Fastify from 'fastify';
import { app } from './app/app';
import { env } from './app/config/env';

const host = env.HOST;
const port = env.PORT;

async function bootstrap() {
  const server = Fastify({ logger: true });

  await server.register(app);
  await server.listen({ port, host });
}

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
