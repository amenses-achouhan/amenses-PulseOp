import 'dotenv/config';
import Fastify from 'fastify';
import { app } from './app/app';

const host = process.env['HOST'] ?? '0.0.0.0';
const port = Number(process.env['API_PORT'] ?? 3001);

async function bootstrap() {
  const server = Fastify({ logger: true });

  await server.register(app);

  await server.listen({ port, host });
}

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
