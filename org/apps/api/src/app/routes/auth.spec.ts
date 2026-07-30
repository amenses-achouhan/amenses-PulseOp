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

  addModel('emailVerificationToken', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    delete: jest.fn(),
  });

  addModel('passwordResetToken', {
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

  addModel('workspaceSettings', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
  });

  return prisma;
}

// ---------------------------------------------------------------------------
// Helper: build a Fastify server with mocked Prisma and no @fastify/cookie
// (which uses ESM dynamic import that Jest cannot intercept).
// Instead we manually decorate request.cookies, reply.setCookie/clearCookie.
// ---------------------------------------------------------------------------
async function buildTestApp(): Promise<FastifyInstance> {
  const server = Fastify();

  // JWT only – no cookie plugin (avoids ESM dynamic-import issue)
  await server.register(jwt, { secret: 'test-jwt-secret-at-least-16-chars!!' });

  // Decorate with mocked prisma
  mockPrisma = createMockPrisma();
  server.decorate('prisma', mockPrisma);

  // Parse cookies from the Cookie header so auth service can read them.
  // We skip decorateRequest (Fastify 5 rejects non-primitive values) and
  // instead set request.cookies directly in the preHandler hook.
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

  // Stub setCookie/clearCookie used by the auth service
  server.decorateReply('setCookie', jest.fn());
  server.decorateReply('clearCookie', jest.fn());

  // Register auth routes directly (bypass autoload so DB-backed routes like
  // health, root, teams, organizations don't cause issues)
  const authRoutes = (await import('./auth')).default;
  await server.register(authRoutes);

  return server;
}

// ---------------------------------------------------------------------------
// Integration tests
// ---------------------------------------------------------------------------
describe('Auth Routes (integration)', () => {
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

  // -------------------------------------------------------------------------
  // POST /auth/signup-workspace
  // -------------------------------------------------------------------------
  describe('POST /auth/signup-workspace', () => {
    const validPayload = {
      organizationName: 'TestOrg',
      workspaceSlug: 'testorg',
      name: 'Alice',
      email: 'alice@testorg.com',
      password: 'securePass123!',
    };

    it('returns 201 when signup succeeds', async () => {
      const txPrisma = createMockPrisma();
      txPrisma.role.findUniqueOrThrow = jest.fn().mockResolvedValue({ id: 'role-owner', rank: 5 });
      txPrisma.organization.create = jest.fn().mockResolvedValue({
        id: 'org-1',
        name: 'TestOrg',
        slug: 'testorg',
      });
      txPrisma.role.createMany = jest.fn().mockResolvedValue({ count: 5 });
      txPrisma.team.create = jest.fn().mockResolvedValue({ id: 'team-1' });
      txPrisma.user.create = jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'alice@testorg.com',
        name: 'Alice',
      });
      txPrisma.organizationMember.create = jest.fn().mockResolvedValue({ id: 'member-1' });
      txPrisma.organization.update = jest.fn().mockResolvedValue({});
      txPrisma.workspaceSettings.create = jest.fn().mockResolvedValue({});
      txPrisma.emailVerificationToken.create = jest.fn().mockResolvedValue({ token: 'verify-token' });

      // The top-level $transaction delegates to callback
      mockPrisma.$transaction = jest.fn((arg: any) => {
        if (Array.isArray(arg)) return Promise.resolve(arg);
        return arg(txPrisma);
      });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/signup-workspace',
        payload: validPayload,
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('user');
      expect(body).toHaveProperty('organization');
    });

    it('returns 400 when payload is invalid', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/signup-workspace',
        payload: { email: 'not-an-email' },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // POST /auth/verify-email
  // -------------------------------------------------------------------------
  describe('POST /auth/verify-email', () => {
    it('returns 200 for valid token', async () => {
      const txPrisma = createMockPrisma();
      txPrisma.emailVerificationToken.findUnique = jest.fn().mockResolvedValue({
        token: 'hashed:valid-token-16chars',
        expiresAt: new Date(Date.now() + 3600_000),
        userId: 'user-1',
        usedAt: null,
      });
      txPrisma.emailVerificationToken.delete = jest.fn().mockResolvedValue({});
      txPrisma.user.update = jest.fn().mockResolvedValue({
        id: 'user-1',
        emailVerifiedAt: new Date(),
      });
      
      mockPrisma.$transaction = jest.fn(async (arg: any) => {
        if (typeof arg === 'function') {
          return arg(txPrisma);
        }
        if (Array.isArray(arg)) return Promise.resolve(arg);
        return arg(txPrisma);
      });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/verify-email',
        payload: { token: 'valid-token-16chars' },
      });

      // Debug: also check that the mock was called
      const txCalls = (mockPrisma.$transaction as jest.Mock).mock.calls;
      expect(txCalls.length).toBe(1);
      expect(res.statusCode).toBe(200);
    });

    it('returns 400 for invalid token', async () => {
      const txPrisma = createMockPrisma();
      txPrisma.emailVerificationToken.findUnique = jest.fn().mockResolvedValue(null);
      mockPrisma.$transaction = jest.fn((arg: any) => arg(txPrisma));

      const res = await app.inject({
        method: 'POST',
        url: '/auth/verify-email',
        payload: { token: 'bad-token' },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // POST /auth/login
  // -------------------------------------------------------------------------
  describe('POST /auth/login', () => {
    it('returns 200 and sets cookies for valid credentials', async () => {
      mockPrisma.organization.findUnique = jest.fn().mockResolvedValue({
        id: 'org-1',
        slug: 'testorg',
        suspended: false,
      });
      mockPrisma.user.findUnique = jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'alice@testorg.com',
        name: 'Alice',
        passwordHash: '$argon2id$mocked_hash',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        lastLoginAt: null,
        mustChangePassword: false,
        memberships: [{
          id: 'member-1',
          userId: 'user-1',
          organizationId: 'org-1',
          roleId: 'role-owner',
          status: 'ACTIVE',
          role: { id: 'role-owner', name: 'OWNER', rank: 5 },
        }],
      });
      mockPrisma.session.create = jest.fn().mockResolvedValue({ id: 'session-1' });
      mockPrisma.$transaction = jest.fn((arg: any) => {
        if (Array.isArray(arg)) return Promise.resolve(arg);
        return arg(mockPrisma);
      });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          organizationSlug: 'testorg',
          email: 'alice@testorg.com',
          password: 'securePass123!',
        },
      });

      expect(res.statusCode).toBe(200);
      // Should have called setCookie on the reply
      const setCookieMock = (app as any).setCookie || res.cookies;
      expect(res.cookies.length).toBeGreaterThanOrEqual(2);
    });

    it('returns 401 for wrong password', async () => {
      // Override verifyPassword to return false
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockResolvedValueOnce(false);

      mockPrisma.organization.findUnique = jest.fn().mockResolvedValue({
        id: 'org-1',
        slug: 'testorg',
        suspended: false,
      });
      mockPrisma.user.findUnique = jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'alice@testorg.com',
        name: 'Alice',
        passwordHash: '$argon2id$mocked_hash',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        lastLoginAt: null,
        mustChangePassword: false,
        memberships: [{
          id: 'member-1',
          userId: 'user-1',
          organizationId: 'org-1',
          roleId: 'role-owner',
          status: 'ACTIVE',
          role: { id: 'role-owner', name: 'OWNER', rank: 5 },
        }],
      });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          organizationSlug: 'testorg',
          email: 'alice@testorg.com',
          password: 'wrong-password',
        },
      });

      expect(res.statusCode).toBe(401);
    });

    it('returns 401 when email is not verified', async () => {
      mockPrisma.organization.findUnique = jest.fn().mockResolvedValue({
        id: 'org-1',
        slug: 'testorg',
        suspended: false,
      });
      mockPrisma.user.findUnique = jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'alice@testorg.com',
        name: 'Alice',
        passwordHash: '$argon2id$mocked_hash',
        status: 'ACTIVE',
        emailVerifiedAt: null,
        lastLoginAt: null,
        mustChangePassword: false,
        memberships: [{
          id: 'member-1',
          userId: 'user-1',
          organizationId: 'org-1',
          status: 'ACTIVE',
          role: { name: 'ADMIN' },
        }],
      });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { organizationSlug: 'testorg', email: 'alice@testorg.com', password: 'SecurePass123!' },
      });

      expect(res.statusCode).toBe(401);
      const body = JSON.parse(res.body);
      expect(body.code).toBe('FORBIDDEN');
    });

    it('returns 401 with PASSWORD_CHANGE_REQUIRED when user must change password', async () => {
      // Fully reset verifyPassword to clear any leftover mockResolvedValueOnce
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockReset();
      verifyPassword.mockResolvedValue(true);

      mockPrisma.organization.findUnique = jest.fn().mockResolvedValue({
        id: 'org-1',
        slug: 'testorg',
        status: 'ACTIVE',
        suspended: false,
      });
      mockPrisma.user.findUnique = jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'alice@testorg.com',
        name: 'Alice',
        passwordHash: '$argon2id$mocked_hash',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        lastLoginAt: null,
        mustChangePassword: true,
        memberships: [{
          id: 'member-1',
          userId: 'user-1',
          organizationId: 'org-1',
          status: 'ACTIVE',
          role: { name: 'ADMIN' },
          organization: { id: 'org-1', slug: 'testorg', suspended: false },
        }],
      });
      mockPrisma.$transaction = jest.fn((arg: any) => {
        if (typeof arg === 'function') return arg(mockPrisma);
        return Promise.resolve(arg);
      });
      mockPrisma.session.create = jest.fn().mockResolvedValue({ id: 'session-1' });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { organizationSlug: 'testorg', email: 'alice@testorg.com', password: 'SecurePass123!' },
      });

      expect(res.statusCode).toBe(401);
      const body = JSON.parse(res.body);
      expect(body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    });
  });

  // -------------------------------------------------------------------------
  // POST /auth/refresh
  // -------------------------------------------------------------------------
  describe('POST /auth/refresh', () => {
    it('returns 200 with new cookies for valid refresh token', async () => {
      // Create a real JWT for the refresh cookie
      const refreshToken = app.jwt.sign(
        { sessionId: 'session-1', type: 'refresh' } as any,
        { expiresIn: '7d' },
      );

      mockPrisma.session.findUnique = jest.fn().mockResolvedValue({
        id: 'session-1',
        userId: 'user-1',
        organizationId: 'org-1',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
        user: {
          id: 'user-1',
          email: 'alice@testorg.com',
          name: 'Alice',
          status: 'ACTIVE',
        },
        organization: {
          id: 'org-1',
          slug: 'testorg',
          status: 'ACTIVE',
        },
      });
      mockPrisma.session.update = jest.fn().mockResolvedValue({});
      mockPrisma.session.create = jest.fn().mockResolvedValue({ id: 'session-2' });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/refresh',
        cookies: { pulseops_refresh: refreshToken },
      });

      expect(res.statusCode).toBe(200);
    });

    it('returns 401 without refresh token', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/refresh',
      });

      expect(res.statusCode).toBe(401);
    });

    it('returns 401 with PASSWORD_CHANGE_REQUIRED when session user must change password', async () => {
      const refreshToken = app.jwt.sign(
        { sub: 'user-1', organizationId: 'org-1', memberId: 'member-1', role: 'ADMIN', email: 'alice@testorg.com' },
        { expiresIn: '7d' },
      );
      mockPrisma.session.findUnique = jest.fn().mockResolvedValue({
        id: 'session-1',
        userId: 'user-1',
        memberId: 'member-1',
        organizationId: 'org-1',
        role: 'ADMIN',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
        user: {
          id: 'user-1',
          email: 'alice@testorg.com',
          status: 'ACTIVE',
          mustChangePassword: true,
        },
        organization: { id: 'org-1', status: 'ACTIVE' },
      });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/refresh',
        cookies: { pulseops_refresh: refreshToken },
      });

      expect(res.statusCode).toBe(401);
      const body = JSON.parse(res.body);
      expect(body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    });

    it('returns 401 when session has expired', async () => {
      const refreshToken = app.jwt.sign(
        { sub: 'user-1', organizationId: 'org-1', memberId: 'member-1', role: 'ADMIN', email: 'alice@testorg.com' },
        { expiresIn: '0s' },
      );

      const res = await app.inject({
        method: 'POST',
        url: '/auth/refresh',
        cookies: { pulseops_refresh: refreshToken },
      });

      expect(res.statusCode).toBe(401);
    });
  });

  // -------------------------------------------------------------------------
  // POST /auth/logout
  // -------------------------------------------------------------------------
  describe('POST /auth/logout', () => {
    it('returns 200 and clears cookies', async () => {
      const refreshToken = app.jwt.sign(
        { sessionId: 'session-1', type: 'refresh' } as any,
        { expiresIn: '7d' },
      );

      mockPrisma.session.updateMany = jest.fn().mockResolvedValue({ count: 1 });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/logout',
        cookies: { pulseops_refresh: refreshToken },
      });

      expect(res.statusCode).toBe(200);
    });
  });

  // -------------------------------------------------------------------------
  // POST /auth/forgot-password
  // -------------------------------------------------------------------------
  describe('POST /auth/forgot-password', () => {
    it('returns 200 (silently accepted) when org exists', async () => {
      mockPrisma.organization.findUnique = jest.fn().mockResolvedValue({
        id: 'org-1',
        slug: 'testorg',
      });
      mockPrisma.user.findFirst = jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'alice@testorg.com',
        name: 'Alice',
      });
      mockPrisma.passwordResetToken.create = jest.fn().mockResolvedValue({});

      const res = await app.inject({
        method: 'POST',
        url: '/auth/forgot-password',
        payload: { organizationSlug: 'testorg', email: 'alice@testorg.com' },
      });

      expect(res.statusCode).toBe(200);
    });

    it('returns 200 even when org does not exist (enumeration prevention)', async () => {
      mockPrisma.organization.findUnique = jest.fn().mockResolvedValue(null);

      const res = await app.inject({
        method: 'POST',
        url: '/auth/forgot-password',
        payload: { organizationSlug: 'nonexistent', email: 'nobody@example.com' },
      });

      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual({ accepted: true });
    });
  });

  // -------------------------------------------------------------------------
  // POST /auth/reset-password
  // -------------------------------------------------------------------------
  describe('POST /auth/reset-password', () => {
    it('returns 200 for valid token', async () => {
      mockPrisma.passwordResetToken.findUnique = jest.fn().mockResolvedValue({
        id: 'prt-1',
        userId: 'user-1',
        expiresAt: new Date(Date.now() + 3600_000),
        usedAt: null,
      });
      mockPrisma.user.findUnique = jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'alice@testorg.com',
        status: 'ACTIVE',
      });
      mockPrisma.user.update = jest.fn().mockResolvedValue({});
      mockPrisma.passwordResetToken.update = jest.fn().mockResolvedValue({});
      mockPrisma.session.deleteMany = jest.fn().mockResolvedValue({ count: 1 });
      mockPrisma.$transaction = jest.fn((arg: any) => {
        if (Array.isArray(arg)) return Promise.resolve(arg);
        return arg(mockPrisma);
      });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/reset-password',
        payload: { token: 'valid-reset-token-16chars', newPassword: 'NewSecurePass1!' },
      });

      expect(res.statusCode).toBe(200);
    });
  });

  // -------------------------------------------------------------------------
  // POST /auth/change-password
  // -------------------------------------------------------------------------
  describe('POST /auth/change-password', () => {
    it('returns 401 when not authenticated', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/change-password',
        payload: { currentPassword: 'old', newPassword: 'NewSecurePass1!' },
      });

      expect(res.statusCode).toBe(401);
    });
  });

  // -------------------------------------------------------------------------
  // GET /auth/me
  // -------------------------------------------------------------------------
  describe('GET /auth/me', () => {
    it('returns 401 when not authenticated', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/auth/me',
      });

      expect(res.statusCode).toBe(401);
    });

    it('returns 200 with auth data for valid access token', async () => {
      const accessToken = app.jwt.sign(
        { sub: 'user-1', organizationId: 'org-1', memberId: 'member-1', role: 'ADMIN', email: 'alice@testorg.com' },
        { expiresIn: '15m' },
      );
      mockPrisma.organizationMember.findFirst = jest.fn().mockResolvedValue({
        id: 'member-1',
        userId: 'user-1',
        organizationId: 'org-1',
        status: 'ACTIVE',
        role: { name: 'ADMIN' },
        user: { email: 'alice@testorg.com' },
      });

      const res = await app.inject({
        method: 'GET',
        url: '/auth/me',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.auth).toBeDefined();
      expect(body.auth.userId).toBe('user-1');
      expect(body.auth.organizationId).toBe('org-1');
      expect(body.auth.role).toBe('ADMIN');
    });

    it('returns 401 for expired access token', async () => {
      const expiredToken = app.jwt.sign(
        { sub: 'user-1', organizationId: 'org-1', memberId: 'member-1', role: 'ADMIN', email: 'alice@testorg.com' },
        { expiresIn: '0s' },
      );

      const res = await app.inject({
        method: 'GET',
        url: '/auth/me',
        cookies: { pulseops_access: expiredToken },
      });

      expect(res.statusCode).toBe(401);
    });
  });

  // -------------------------------------------------------------------------
  // Auth Flow: signup -> login -> refresh -> logout
  // -------------------------------------------------------------------------
  describe('Auth full flow', () => {
    it('completes signup -> login -> refresh -> logout sequence', async () => {
      // --- Step 1: Signup ---
      const txPrisma = createMockPrisma();
      txPrisma.role.findUniqueOrThrow = jest.fn().mockResolvedValue({ id: 'role-owner', rank: 5 });
      txPrisma.organization.create = jest.fn().mockResolvedValue({ id: 'org-1', name: 'TestOrg', slug: 'testorg' });
      txPrisma.role.createMany = jest.fn().mockResolvedValue({ count: 5 });
      txPrisma.team.create = jest.fn().mockResolvedValue({ id: 'team-1' });
      txPrisma.user.create = jest.fn().mockResolvedValue({ id: 'user-1', email: 'alice@testorg.com', name: 'Alice' });
      txPrisma.organizationMember.create = jest.fn().mockResolvedValue({ id: 'member-1' });
      txPrisma.organization.update = jest.fn().mockResolvedValue({});
      txPrisma.workspaceSettings.create = jest.fn().mockResolvedValue({});
      txPrisma.emailVerificationToken.create = jest.fn().mockResolvedValue({ token: 'verify-token' });
      mockPrisma.$transaction = jest.fn((arg: any) => {
        if (Array.isArray(arg)) return Promise.resolve(arg);
        return arg(txPrisma);
      });

      const signupRes = await app.inject({
        method: 'POST',
        url: '/auth/signup-workspace',
        payload: { organizationName: 'TestOrg', workspaceSlug: 'testorg', name: 'Alice', email: 'alice@testorg.com', password: 'securePass123!' },
      });
      expect(signupRes.statusCode).toBe(201);

      // --- Step 2: Verify email ---
      jest.clearAllMocks();
      const verifyTxPrisma = createMockPrisma();
      verifyTxPrisma.emailVerificationToken.findUnique = jest.fn().mockResolvedValue({
        token: 'hashed:valid-token-16chars',
        expiresAt: new Date(Date.now() + 3600_000),
        userId: 'user-1',
        usedAt: null,
      });
      verifyTxPrisma.emailVerificationToken.delete = jest.fn().mockResolvedValue({});
      verifyTxPrisma.user.update = jest.fn().mockResolvedValue({ id: 'user-1', emailVerifiedAt: new Date() });
      mockPrisma.$transaction = jest.fn((arg: any) => {
        if (typeof arg === 'function') return arg(verifyTxPrisma);
        if (Array.isArray(arg)) return Promise.resolve(arg);
        return arg(verifyTxPrisma);
      });

      const verifyRes = await app.inject({
        method: 'POST',
        url: '/auth/verify-email',
        payload: { token: 'valid-token-16chars' },
      });
      expect(verifyRes.statusCode).toBe(200);

      // --- Step 3: Login ---
      jest.clearAllMocks();
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockReset();
      verifyPassword.mockResolvedValue(true);
      mockPrisma.organization.findUnique = jest.fn().mockResolvedValue({
        id: 'org-1', slug: 'testorg', status: 'ACTIVE', suspended: false,
      });
      mockPrisma.user.findUnique = jest.fn().mockResolvedValue({
        id: 'user-1', email: 'alice@testorg.com', name: 'Alice',
        passwordHash: '$argon2id$mocked_hash',
        status: 'ACTIVE', emailVerifiedAt: new Date(), lastLoginAt: null,
        mustChangePassword: false,
        memberships: [{
          id: 'member-1', userId: 'user-1', organizationId: 'org-1',
          status: 'ACTIVE', role: { name: 'ADMIN' },
          organization: { id: 'org-1', slug: 'testorg', suspended: false },
        }],
      });
      mockPrisma.$transaction = jest.fn((arg: any) => {
        if (typeof arg === 'function') return arg(mockPrisma);
        return Promise.resolve(arg);
      });
      mockPrisma.session.create = jest.fn().mockResolvedValue({ id: 'session-1' });
      mockPrisma.user.update = jest.fn().mockResolvedValue({});

      const loginRes = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { organizationSlug: 'testorg', email: 'alice@testorg.com', password: 'SecurePass123!' },
      });
      expect(loginRes.statusCode).toBe(200);
      expect(loginRes.cookies.length).toBeGreaterThanOrEqual(2);

      // --- Step 4: Refresh ---
      jest.clearAllMocks();
      const refreshToken = app.jwt.sign(
        { sub: 'user-1', organizationId: 'org-1', memberId: 'member-1', role: 'ADMIN', email: 'alice@testorg.com' },
        { expiresIn: '7d' },
      );
      mockPrisma.session.findUnique = jest.fn().mockResolvedValue({
        id: 'session-1', userId: 'user-1', memberId: 'member-1',
        organizationId: 'org-1', role: 'ADMIN',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
        user: { id: 'user-1', email: 'alice@testorg.com', status: 'ACTIVE', mustChangePassword: false },
        organization: { id: 'org-1', status: 'ACTIVE' },
      });
      mockPrisma.organizationMember.findFirstOrThrow = jest.fn().mockResolvedValue({
        id: 'member-1', userId: 'user-1', organizationId: 'org-1', status: 'ACTIVE',
        role: { name: 'ADMIN' },
      });
      mockPrisma.session.update = jest.fn().mockResolvedValue({});
      mockPrisma.session.create = jest.fn().mockResolvedValue({ id: 'session-2' });

      const refreshRes = await app.inject({
        method: 'POST',
        url: '/auth/refresh',
        cookies: { pulseops_refresh: refreshToken },
      });
      expect(refreshRes.statusCode).toBe(200);

      // --- Step 5: Logout ---
      jest.clearAllMocks();
      mockPrisma.session.updateMany = jest.fn().mockResolvedValue({ count: 1 });

      const logoutRes = await app.inject({
        method: 'POST',
        url: '/auth/logout',
        cookies: { pulseops_refresh: refreshToken },
      });
      expect(logoutRes.statusCode).toBe(200);
    });
  });

  // -------------------------------------------------------------------------
  // Tenant isolation
  // -------------------------------------------------------------------------
  describe('tenant isolation', () => {
    it('returns 401 when access token org does not match member org', async () => {
      const accessToken = app.jwt.sign(
        { sub: 'user-1', organizationId: 'org-other', memberId: 'member-1', role: 'ADMIN', email: 'alice@testorg.com' },
        { expiresIn: '15m' },
      );
      mockPrisma.organizationMember.findFirst = jest.fn().mockResolvedValue(null);

      const res = await app.inject({
        method: 'GET',
        url: '/auth/me',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(401);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Session is no longer active');
    });
  });
});
