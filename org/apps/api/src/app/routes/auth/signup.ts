import { FastifyInstance } from 'fastify';
import { hash } from '@pulseops/auth';
import { prisma } from '@pulseops/data-access';
import { SessionService } from '@pulseops/auth';
import { SessionRepository } from '@pulseops/data-access';

const sessionService = new SessionService(new SessionRepository());

interface SignupBody {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  orgName: string;
}

export default async function signupRoutes(app: FastifyInstance) {
  app.post<{ Body: SignupBody }>('/auth/signup', async (request, reply) => {
    const { email, password, firstName, lastName, orgName } = request.body;

    // Validate required fields
    if (!email || !password || !firstName || !lastName || !orgName) {
      return reply.status(422).send({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'All fields are required: email, password, firstName, lastName, orgName',
        code: 'VALIDATION_ERROR',
      });
    }

    // Check for existing user
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return reply.status(409).send({
        statusCode: 409,
        error: 'Conflict',
        message: 'An account with this email already exists',
        code: 'DUPLICATE_ENTRY',
      });
    }

    // Hash password
    const passwordHash = await hash(password);

    // Get default free plan (or create one)
    let plan = await prisma.plan.findUnique({ where: { name: 'Free' } });
    if (!plan) {
      plan = await prisma.plan.create({
        data: {
          name: 'Free',
          priceMonthly: 0,
          priceYearly: 0,
          maxUsers: 5,
          maxIntegrations: 3,
          features: '{}',
        },
      });
    }

    // Create tenant, user, and membership in a transaction
    const result = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          slug: orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
          name: orgName,
          planId: plan.id,
        },
      });

      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName,
          lastName,
        },
      });

      await tx.tenantUser.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          role: 'OWNER',
        },
      });

      return { tenant, user };
    });

    // Create session
    const { sessionId, refreshToken } = await sessionService.createSession(
      result.user.id,
      result.tenant.id,
      request.ip,
      request.headers['user-agent'],
    );

    // Generate access token
    const { signAccessToken } = await import('@pulseops/auth');
    const accessToken = signAccessToken({
      sub: result.user.id,
      tid: result.tenant.id,
      sid: sessionId,
      role: 'OWNER',
      email: result.user.email,
    });

    return reply.status(201).send({
      user: {
        id: result.user.id,
        email: result.user.email,
        firstName: result.user.firstName,
        lastName: result.user.lastName,
      },
      tenant: {
        id: result.tenant.id,
        name: result.tenant.name,
        slug: result.tenant.slug,
      },
      accessToken,
      refreshToken,
    });
  });
}