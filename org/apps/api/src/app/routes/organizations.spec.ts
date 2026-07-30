import Fastify, { type FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';

// ---------------------------------------------------------------------------
// Hoisted mock vars — must be `var` so jest.mock factories can reference them
// ---------------------------------------------------------------------------
var mockPrisma: Record<string, any>;
var mockEmailService: Record<string, jest.Mock>;

jest.mock('../config/env', () => ({
  env: {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://test:test@localhost:5432/test?schema=public',
    JWT_SECRET: 'test-jwt-secret-at-least-16-chars!!',
    FRONTEND_URL: 'http://localhost:3001',
    ACCESS_TOKEN_TTL_SECONDS: 900,
    REFRESH_TOKEN_TTL_SECONDS: 604800,
    INVITATION_TTL_HOURS: 72,
    EMAIL_VERIFICATION_TTL_HOURS: 24,
    PASSWORD_RESET_TTL_MINUTES: 60,
    AUTH_RATE_LIMIT_MAX: 9999,
    AUTH_RATE_LIMIT_WINDOW: '1 minute',
    RESEND_API_KEY: undefined,
    EMAIL_FROM: 'test@pulseops.dev',
    COOKIE_SECURE: false,
  },
  cookieSecure: false,
  authCookieNames: {
    access: 'pulseops_access',
    refresh: 'pulseops_refresh',
  },
}));

jest.mock('../services/email.service', () => {
  const svc = {
    sendVerificationEmail: jest.fn().mockResolvedValue({ accepted: true }),
    sendInvitationEmail: jest.fn().mockResolvedValue({ accepted: true }),
    sendPasswordResetEmail: jest.fn().mockResolvedValue({ accepted: true }),
  };
  mockEmailService = svc;
  return { emailService: svc };
});

jest.mock('../utils/crypto', () => ({
  hashPassword: jest.fn().mockResolvedValue('$argon2id$mocked_hash'),
  verifyPassword: jest.fn().mockResolvedValue(true),
  hashToken: jest.fn().mockImplementation((token: string) => `hashed:${token}`),
  normalizeEmail: jest.fn().mockImplementation((email: string) => email.toLowerCase()),
  randomToken: jest.fn().mockReturnValue('mock-random-token'),
  randomTemporaryPassword: jest.fn().mockReturnValue('Temp0rary!Pass'),
  addHours: jest.fn().mockImplementation((h: number) => new Date(Date.now() + h * 3600_000)),
  addMinutes: jest.fn().mockImplementation((m: number) => new Date(Date.now() + m * 60_000)),
  addSeconds: jest.fn().mockImplementation((s: number) => new Date(Date.now() + s * 1000)),
  slugify: jest.fn().mockImplementation((value: string) => value.toLowerCase().replace(/\s+/g, '-')),
}));

// ---------------------------------------------------------------------------
// Helper: create a minimal mock-Prisma object
// ---------------------------------------------------------------------------
type MockModel = Record<string, jest.Mock>;

function model(methods: Record<string, jest.Mock>): MockModel {
  return methods;
}

function createMockPrisma() {
  const prisma: Record<string, any> = {
    $transaction: jest.fn((arg: any) => {
      if (Array.isArray(arg)) {
        return Promise.resolve(arg);
      }
      return arg(prisma);
    }),
  };

  const addModel = (name: string, methods: Record<string, jest.Mock>) => {
    prisma[name] = model(methods);
  };

  addModel('organization', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
  });

  addModel('user', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  });

  addModel('role', {
    create: jest.fn(),
    createMany: jest.fn(),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    findFirst: jest.fn(),
    findFirstOrThrow: jest.fn(),
  });

  addModel('organizationMember', {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    findFirst: jest.fn(),
    findFirstOrThrow: jest.fn(),
    update: jest.fn(),
    deleteMany: jest.fn(),
  });

  addModel('session', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
    deleteMany: jest.fn(),
  });

  addModel('invitation', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
  });

  addModel('team', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
  });

  return prisma;
}

// ---------------------------------------------------------------------------
// Helper: build a Fastify server with mocked Prisma and organization routes
// ---------------------------------------------------------------------------
async function buildTestApp(): Promise<FastifyInstance> {
  const server = Fastify();

  // JWT only – no cookie plugin (avoids ESM dynamic-import issue)
  await server.register(jwt, { secret: 'test-jwt-secret-at-least-16-chars!!' });

  // Decorate with mocked prisma
  mockPrisma = createMockPrisma();
  server.decorate('prisma', mockPrisma);

  // Parse cookies from the Cookie header so auth guard can read them.
  server.addHook('preHandler', (request: any, _reply, done) => {
    const header = request.headers.cookie;
    const parsed: Record<string, string> = {};
    if (header) {
      header.split(';').forEach((pair: string) => {
        const idx = pair.indexOf('=');
        if (idx > -1) {
          parsed[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
        }
      });
    }
    request.cookies = parsed;
    done();
  });

  // Stub setCookie/clearCookie used by auth service
  server.decorateReply('setCookie', jest.fn());
  server.decorateReply('clearCookie', jest.fn());

  // Register organization routes
  const organizationRoutes = (await import('./organizations')).default;
  await server.register(organizationRoutes);

  return server;
}

// ---------------------------------------------------------------------------
// Helpers for authenticated requests
// ---------------------------------------------------------------------------
function signToken(app: FastifyInstance, overrides: Record<string, any> = {}) {
  return app.jwt.sign(
    {
      sub: 'user-1',
      organizationId: 'org-1',
      memberId: 'member-1',
      role: 'OWNER',
      email: 'owner@testorg.com',
      ...overrides,
    },
    { expiresIn: '15m' },
  );
}

function mockActiveMember(overrides: Record<string, any> = {}) {
  mockPrisma.organizationMember.findFirst = jest.fn().mockResolvedValue({
    id: 'member-1',
    userId: 'user-1',
    organizationId: 'org-1',
    status: 'ACTIVE',
    role: { name: 'OWNER' },
    user: { email: 'owner@testorg.com' },
    ...overrides,
  });
}

// ---------------------------------------------------------------------------
// Integration tests
// ---------------------------------------------------------------------------
describe('Organization Routes (integration)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // -----------------------------------------------------------------------
  // GET /organizations/:id/members
  // -----------------------------------------------------------------------
  describe('GET /organizations/:id/members', () => {
    it('returns members with full visibility for OWNER', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      const mockMembers = [
        {
          id: 'member-1',
          organizationId: 'org-1',
          userId: 'user-1',
          user: { id: 'user-1', name: 'Alice', email: 'alice@testorg.com', status: 'ACTIVE', mustChangePassword: false },
          role: { id: 'role-1', name: 'OWNER' },
          team: { id: 'team-1', name: 'Engineering' },
        },
      ];
      mockPrisma.organizationMember.findMany = jest.fn().mockResolvedValue(mockMembers);

      const res = await app.inject({
        method: 'GET',
        url: '/organizations/org-1/members',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(1);
      expect(body[0].user.email).toBe('alice@testorg.com');
      expect(body[0].user.status).toBe('ACTIVE');
    });

    it('returns limited fields for DEVELOPER', async () => {
      const accessToken = signToken(app, { role: 'DEVELOPER' });
      mockActiveMember({ role: { name: 'DEVELOPER' } });

      const mockMembers = [
        {
          id: 'member-2',
          organizationId: 'org-1',
          userId: 'user-2',
          user: { id: 'user-2', name: 'Bob' },
          role: { id: 'role-5', name: 'DEVELOPER' },
          team: null,
        },
      ];
      mockPrisma.organizationMember.findMany = jest.fn().mockResolvedValue(mockMembers);

      const res = await app.inject({
        method: 'GET',
        url: '/organizations/org-1/members',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body[0].user.email).toBeUndefined();
      expect(body[0].user.name).toBe('Bob');
    });

    it('returns 403 for cross-org access', async () => {
      const accessToken = signToken(app, { organizationId: 'org-other' });
      mockActiveMember({ organizationId: 'org-other' });

      const res = await app.inject({
        method: 'GET',
        url: '/organizations/org-1/members',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(403);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Organization access denied');
    });

    it('returns 401 unauthenticated', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/organizations/org-1/members',
      });

      expect(res.statusCode).toBe(401);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Authentication required');
    });
  });

  // -----------------------------------------------------------------------
  // POST /organizations/:id/invitations
  // -----------------------------------------------------------------------
  describe('POST /organizations/:id/invitations', () => {
    it('creates invitation when auth + role allows', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      const mockInviteResult = {
        invitation: { id: 'invite-1', expiresAt: new Date(), status: 'PENDING' },
        user: { id: 'user-new', name: null, email: 'newuser@test.com' },
        member: { id: 'member-new', status: 'PENDING', role: 'DEVELOPER' },
        email: { delivered: true },
      };

      // AuthService.createInvitation uses $transaction internally
      mockPrisma.$transaction = jest.fn((arg: any) => {
        if (typeof arg === 'function') {
          return arg(mockPrisma);
        }
        return Promise.resolve(arg);
      });

      // Mock the calls that happen inside createInvitation's $transaction
      mockPrisma.organization.findUniqueOrThrow = jest.fn().mockResolvedValue({ id: 'org-1', name: 'TestOrg' });
      mockPrisma.role.findUniqueOrThrow = jest.fn().mockResolvedValue({ id: 'role-5', name: 'DEVELOPER' });
      mockPrisma.team.findFirst = jest.fn().mockResolvedValue({ id: 'team-default', name: 'Default' }); // default team lookup
      mockPrisma.user.findUnique = jest.fn().mockResolvedValue(null); // no existing user
      mockPrisma.user.create = jest.fn().mockResolvedValue({ id: 'user-new', name: null, email: 'newuser@test.com' });
      mockPrisma.organizationMember.create = jest.fn().mockResolvedValue({ id: 'member-new', status: 'PENDING' });
      mockPrisma.invitation.create = jest.fn().mockResolvedValue({ id: 'invite-1', expiresAt: new Date(), status: 'PENDING' });

      // Mock user.update called after the transaction
      mockPrisma.user.update = jest.fn().mockResolvedValue({ id: 'user-new', name: null, email: 'newuser@test.com', status: 'INVITED' });

      const res = await app.inject({
        method: 'POST',
        url: '/organizations/org-1/invitations',
        cookies: { pulseops_access: accessToken },
        payload: {
          name: 'New User',
          email: 'newuser@test.com',
          role: 'DEVELOPER',
        },
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body.invitation.id).toBe('invite-1');
    });

    it('rejects DEVELOPER inviter', async () => {
      const accessToken = signToken(app, { role: 'DEVELOPER' });
      mockActiveMember({ role: { name: 'DEVELOPER' } });

      const res = await app.inject({
        method: 'POST',
        url: '/organizations/org-1/invitations',
        cookies: { pulseops_access: accessToken },
        payload: {
          email: 'newuser@test.com',
          role: 'DEVELOPER',
        },
      });

      expect(res.statusCode).toBe(403);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('You do not have access to this resource');
    });

    it('rejects invalid role target (ADMIN inviting OWNER)', async () => {
      const accessToken = signToken(app, { role: 'ADMIN' });
      mockActiveMember({ role: { name: 'ADMIN' } });

      const res = await app.inject({
        method: 'POST',
        url: '/organizations/org-1/invitations',
        cookies: { pulseops_access: accessToken },
        payload: {
          email: 'newuser@test.com',
          role: 'OWNER',
        },
      });

      expect(res.statusCode).toBe(403);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('You cannot invite a user with that role');
    });

    it('returns 400 for invalid body (missing email)', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      const res = await app.inject({
        method: 'POST',
        url: '/organizations/org-1/invitations',
        cookies: { pulseops_access: accessToken },
        payload: { role: 'DEVELOPER' },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  // -----------------------------------------------------------------------
  // POST /organizations/:id/invitations/:invitationId/resend
  // -----------------------------------------------------------------------
  describe('POST /organizations/:id/invitations/:invitationId/resend', () => {
    it('resends invitation when auth + role allows', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      // AuthService.resendInvitation uses findFirst directly, then $transaction
      mockPrisma.invitation.findFirst = jest.fn().mockResolvedValue({
        id: 'invite-1',
        organizationId: 'org-1',
        status: 'PENDING',
        resendCount: 0,
        user: { id: 'user-1', email: 'user@test.com', name: 'User' },
        organization: { id: 'org-1', name: 'TestOrg' },
      });

      // $transaction mock: invoke callback with mockPrisma as tx
      mockPrisma.$transaction = jest.fn((arg: any) => {
        if (typeof arg === 'function') {
          return arg(mockPrisma);
        }
        return Promise.resolve(arg);
      });

      mockPrisma.user.update = jest.fn().mockResolvedValue({
        id: 'user-1',
        passwordHash: 'updated-hash',
        status: 'INVITED',
        mustChangePassword: true,
      });
      mockPrisma.invitation.update = jest.fn().mockResolvedValue({
        id: 'invite-1',
        status: 'PENDING',
        expiresAt: new Date(),
        resendCount: 1,
      });

      const res = await app.inject({
        method: 'POST',
        url: '/organizations/org-1/invitations/invite-1/resend',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(200);
    });

    it('returns 403 for DEVELOPER role', async () => {
      const accessToken = signToken(app, { role: 'DEVELOPER' });
      mockActiveMember({ role: { name: 'DEVELOPER' } });

      const res = await app.inject({
        method: 'POST',
        url: '/organizations/org-1/invitations/invite-1/resend',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(403);
    });
  });
});
