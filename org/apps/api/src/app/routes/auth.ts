import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AuthService } from '../services/auth.service';
import { authCookieNames } from '../config/env';
import { authenticate } from '../services/auth.guard';
import { errorResponse } from '../utils/errors';

const signupSchema = z.object({
  organizationName: z.string().min(2),
  workspaceSlug: z.string().min(2),
  name: z.string().min(1).optional(),
  email: z.string().email(),
  password: z.string().min(8),
  phone: z.string().optional(),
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

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});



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

  app.post(
    '/auth/signup-workspace',
    {
      config: {
        rateLimit: {
          max: 3,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
    try {
      const body = signupSchema.parse(request.body);
      const result = await authService.signupWorkspace(body);
      return reply.code(201).send(result);
    } catch (error) {
      return reply.code(400).send(errorResponse(error));
    }
  });

  app.post(
    '/auth/verify-email',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
    try {
      const body = tokenSchema.parse(request.body);
      return await authService.verifyEmail(body.token);
    } catch (error) {
      return reply.code(400).send(errorResponse(error));
    }
  });

  app.post(
    '/auth/login',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
    try {
      const body = loginSchema.parse(request.body);
      return await authService.login(app, reply, body);
    } catch (error) {
      return reply.code(401).send(errorResponse(error));
    }
  });

  app.post(
    '/auth/refresh',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
    try {
      return await authService.refresh(
        app,
        reply,
        request.cookies?.[authCookieNames.refresh]
      );
    } catch (error) {
      return reply.code(401).send(errorResponse(error));
    }
  });

  app.post('/auth/logout', async (request, reply) => {
    return authService.logout(reply, request.cookies?.[authCookieNames.refresh]);
  });

  app.post(
    '/auth/complete-invitation',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
    try {
      const body = completeInvitationSchema.parse(request.body);
      return await authService.completeInvitation(app, reply, body);
    } catch (error) {
      return reply.code(400).send(errorResponse(error));
    }
  });

  app.post(
    '/auth/change-password',
    {
      preHandler: (request, reply) => authenticate(app, request, reply),
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      try {
        if (!request.auth) {
          return reply.code(401).send({ error: 'Authentication required' });
        }
        const body = changePasswordSchema.parse(request.body);
        return await authService.changePassword(
          request.auth.userId,
          request.auth.organizationId,
          body.currentPassword,
          body.newPassword
        );
      } catch (error) {
        return reply.code(400).send(errorResponse(error));
      }
    }
  );

  app.post(
    '/auth/forgot-password',
    {
      config: {
        rateLimit: {
          max: 2,
          timeWindow: '1 hour',
        },
      },
    },
    async (request, reply) => {
    try {
      const body = forgotPasswordSchema.parse(request.body);
      return await authService.forgotPassword(body);
    } catch (error) {
      return reply.code(400).send(errorResponse(error));
    }
  });

  app.post(
    '/auth/reset-password',
    {
      config: {
        rateLimit: {
          max: 3,
          timeWindow: '1 hour',
        },
      },
    },
    async (request, reply) => {
    try {
      const body = resetPasswordSchema.parse(request.body);
      return await authService.resetPassword(body);
    } catch (error) {
      return reply.code(400).send(errorResponse(error));
    }
  });
}
