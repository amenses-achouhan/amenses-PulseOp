import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AuthService } from '../services/auth.service';

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  tenantName: z.string().min(1),
  name: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export default async function authRoutes(app: FastifyInstance) {
  const authService = new AuthService();

  app.post('/auth/signup', async (request, reply) => {
    const parsedBody = signupSchema.safeParse(request.body);

    if (!parsedBody.success) {
      return reply.code(400).send({
        message: 'Validation failed',
        errors: parsedBody.error.issues,
      });
    }

    try {
      const result = await authService.signup(parsedBody.data);

      const token = await reply.jwtSign({
        userId: result.user.id,
        tenantId: result.tenant.id,
        role: result.role,
      });

      return reply.code(201).send({
        token,
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
        },
        tenant: result.tenant,
        role: result.role,
      });
    } catch (error: unknown) {
      if (error instanceof Error) {
        switch (error.message) {
          case 'User with this email already exists':
            return reply.conflict(error.message);

          default:
            break;
        }
      }

      return reply.internalServerError();
    }
  });

  app.post('/auth/login', async (request, reply) => {
    const parsedBody = loginSchema.safeParse(request.body);

    if (!parsedBody.success) {
      return reply.code(400).send({
        message: 'Validation failed',
        errors: parsedBody.error.issues,
      });
    }

    try {
      const result = await authService.login(parsedBody.data);

      const token = await reply.jwtSign({
        userId: result.user.id,
        tenantId: result.tenant.id,
        role: result.role,
      });

      return reply.code(200).send({
        token,
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
        },
        tenant: result.tenant,
        role: result.role,
      });
    } catch (error: unknown) {
      if (error instanceof Error) {
        switch (error.message) {
          case 'Invalid email or password':
            return reply.unauthorized(error.message);

          default:
            break;
        }
      }

      return reply.internalServerError();
    }
  });
}