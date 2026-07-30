import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AuthService } from '../services/auth.service';
import { authCookieNames } from '../config/env';
import { authenticate } from '../services/auth.guard';

const signupSchema = z.object({
  organizationName: z.string().min(2),
  workspaceSlug: z.string().min(2),
  name: z.string().min(1).optional(),
  email: z.string().email(),
  password: z.string().min(8),
});

const loginSchema = z.object({
  organizationSlug: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(1),
});

const tokenSchema = z.object({
  token: z.string().min(16),
});

const completeInvitationSchema = z.object({
  token: z.string().min(16),
  temporaryPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

const forgotPasswordSchema = z.object({
  organizationSlug: z.string().min(2),
  email: z.string().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(8),
});

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Request failed';
}

export default async function authRoutes(app: FastifyInstance) {
  const authService = new AuthService(app.prisma);

  app.get(
    '/auth/me',
    { preHandler: (request, reply) => authenticate(app, request, reply) },
    async (request, reply) => {
      if (!request.auth) {
        return reply.code(401).send({ error: 'Authentication required' });
      }

      return { auth: request.auth };
    }
  );

  app.post('/auth/signup-workspace', async (request, reply) => {
    try {
      const body = signupSchema.parse(request.body);
      const result = await authService.signupWorkspace(body);
      return reply.code(201).send(result);
    } catch (error) {
      return reply.code(400).send({ error: errorMessage(error) });
    }
  });

  app.post('/auth/verify-email', async (request, reply) => {
    try {
      const body = tokenSchema.parse(request.body);
      return await authService.verifyEmail(body.token);
    } catch (error) {
      return reply.code(400).send({ error: errorMessage(error) });
    }
  });

  app.post('/auth/login', async (request, reply) => {
    try {
      const body = loginSchema.parse(request.body);
      return await authService.login(app, reply, body);
    } catch (error) {
      return reply.code(401).send({ error: errorMessage(error) });
    }
  });

  app.post('/auth/refresh', async (request, reply) => {
    try {
      return await authService.refresh(
        app,
        reply,
        request.cookies?.[authCookieNames.refresh]
      );
    } catch (error) {
      return reply.code(401).send({ error: errorMessage(error) });
    }
  });

  app.post('/auth/logout', async (request, reply) => {
    return authService.logout(reply, request.cookies?.[authCookieNames.refresh]);
  });

  app.post('/auth/complete-invitation', async (request, reply) => {
    try {
      const body = completeInvitationSchema.parse(request.body);
      return await authService.completeInvitation(app, reply, body);
    } catch (error) {
      return reply.code(400).send({ error: errorMessage(error) });
    }
  });

  app.post('/auth/forgot-password', async (request, reply) => {
    try {
      const body = forgotPasswordSchema.parse(request.body);
      return await authService.forgotPassword(body);
    } catch (error) {
      return reply.code(400).send({ error: errorMessage(error) });
    }
  });

  app.post('/auth/reset-password', async (request, reply) => {
    try {
      const body = resetPasswordSchema.parse(request.body);
      return await authService.resetPassword(body);
    } catch (error) {
      return reply.code(400).send({ error: errorMessage(error) });
    }
  });
}
