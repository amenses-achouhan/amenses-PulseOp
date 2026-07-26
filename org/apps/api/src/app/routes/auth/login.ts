import { FastifyInstance } from 'fastify';
import { verify, signAccessToken } from '@pulseops/auth';
import { prisma } from '@pulseops/data-access';
import { SessionService, InvalidCredentialsException } from '@pulseops/auth';
import { SessionRepository } from '@pulseops/data-access';

const sessionService = new SessionService(new SessionRepository());

interface LoginBody {
  email: string;
  password: string;
}

export default async function loginRoutes(app: FastifyInstance) {
  app.post<{ Body: LoginBody }>('/auth/login', async (request, reply) => {
    const { email, password } = request.body;

    if (!email || !password) {
      return reply.status(422).send({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'Email and password are required',
        code: 'VALIDATION_ERROR',
      });
    }

    // Lookup user with password hash
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordHash) {
      throw new InvalidCredentialsException('Invalid email or password');
    }

    // Verify password
    const isValid = await verify(user.passwordHash, password);
    if (!isValid) {
      throw new InvalidCredentialsException('Invalid email or password');
    }

    // Get the user's primary tenant (first one they belong to)
    const membership = await prisma.tenantUser.findFirst({
      where: { userId: user.id },
      include: { tenant: true },
    });

    if (!membership) {
      throw new InvalidCredentialsException('No organization found for this user');
    }

    // Create session
    const { sessionId, refreshToken } = await sessionService.createSession(
      user.id,
      membership.tenant.id,
      request.ip,
      request.headers['user-agent'],
    );

    // Generate access token
    const accessToken = signAccessToken({
      sub: user.id,
      tid: membership.tenant.id,
      sid: sessionId,
      role: membership.role,
      email: user.email,
    });

    return reply.status(200).send({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      tenant: {
        id: membership.tenant.id,
        name: membership.tenant.name,
        slug: membership.tenant.slug,
      },
      accessToken,
      refreshToken,
    });
  });
}