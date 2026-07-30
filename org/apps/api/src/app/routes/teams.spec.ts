import Fastify, { type FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';

// ---------------------------------------------------------------------------
// Hoisted mock vars — must be `var` so jest.mock factories can reference them
// ---------------------------------------------------------------------------
var mockPrisma: Record<string, any>;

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

  addModel('organizationMember', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    findFirst: jest.fn(),
    findFirstOrThrow: jest.fn(),
    update: jest.fn(),
    deleteMany: jest.fn(),
  });

  addModel('team', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    delete: jest.fn(),
  });

  return prisma;
}

// ---------------------------------------------------------------------------
// Helper: build a Fastify server with mocked Prisma and team routes only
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

  // Stub setCookie/clearCookie (used by auth service, not directly by team routes)
  server.decorateReply('setCookie', jest.fn());
  server.decorateReply('clearCookie', jest.fn());

  // Register team routes only
  const teamRoutes = (await import('./teams')).default;
  await server.register(teamRoutes);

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
      role: 'ADMIN',
      email: 'admin@testorg.com',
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
    role: { name: 'ADMIN' },
    user: { email: 'admin@testorg.com' },
    ...overrides,
  });
}

// ---------------------------------------------------------------------------
// Integration tests
// ---------------------------------------------------------------------------
describe('Team Routes (integration)', () => {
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
  // POST /teams
  // -----------------------------------------------------------------------
  describe('POST /teams', () => {
    it('creates team when auth + role allows', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      const mockTeam = { id: 'team-1', organizationId: 'org-1', name: 'Engineering' };
      mockPrisma.team.create = jest.fn().mockResolvedValue(mockTeam);
      mockPrisma.team.findUnique = jest.fn().mockResolvedValue(null);

      const res = await app.inject({
        method: 'POST',
        url: '/teams',
        cookies: { pulseops_access: accessToken },
        payload: { name: 'Engineering' },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.id).toBe('team-1');
      expect(body.name).toBe('Engineering');
    });

    it('returns 401 unauthenticated', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/teams',
        payload: { name: 'Engineering' },
      });

      expect(res.statusCode).toBe(401);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Authentication required');
    });

    it('returns 403 for DEVELOPER role', async () => {
      const accessToken = signToken(app, { role: 'DEVELOPER' });
      mockActiveMember({ role: { name: 'DEVELOPER' } });

      const res = await app.inject({
        method: 'POST',
        url: '/teams',
        cookies: { pulseops_access: accessToken },
        payload: { name: 'Engineering' },
      });

      expect(res.statusCode).toBe(403);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('You do not have access to this resource');
    });

    it('returns 400 for invalid body (name too short)', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      const res = await app.inject({
        method: 'POST',
        url: '/teams',
        cookies: { pulseops_access: accessToken },
        payload: { name: 'A' },
      });

      expect(res.statusCode).toBe(400);
    });

    it('returns 400 when service throws AppError (e.g. duplicate name)', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      mockPrisma.team.findUnique = jest.fn().mockResolvedValue({
        id: 'team-existing',
        organizationId: 'org-1',
        name: 'Engineering',
      });

      const res = await app.inject({
        method: 'POST',
        url: '/teams',
        cookies: { pulseops_access: accessToken },
        payload: { name: 'Engineering' },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.code).toBe('CONFLICT');
    });
  });

  // -----------------------------------------------------------------------
  // GET /teams
  // -----------------------------------------------------------------------
  describe('GET /teams', () => {
    it('lists teams', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      const mockTeams = [
        { id: 'team-1', organizationId: 'org-1', name: 'Engineering', _count: { members: 5 } },
        { id: 'team-2', organizationId: 'org-1', name: 'Marketing', _count: { members: 2 } },
      ];
      mockPrisma.team.findMany = jest.fn().mockResolvedValue(mockTeams);

      const res = await app.inject({
        method: 'GET',
        url: '/teams',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(2);
      expect(body[0].name).toBe('Engineering');
    });

    it('returns 401 unauthenticated', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/teams',
      });

      expect(res.statusCode).toBe(401);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Authentication required');
    });
  });

  // -----------------------------------------------------------------------
  // GET /teams/:id
  // -----------------------------------------------------------------------
  describe('GET /teams/:id', () => {
    it('returns team by id', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      const mockTeam = { id: 'team-1', organizationId: 'org-1', name: 'Engineering', _count: { members: 5 } };
      mockPrisma.team.findUnique = jest.fn().mockResolvedValue(mockTeam);

      const res = await app.inject({
        method: 'GET',
        url: '/teams/team-1',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.id).toBe('team-1');
      expect(body.name).toBe('Engineering');
    });

    it('returns 404 for missing team', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      mockPrisma.team.findUnique = jest.fn().mockResolvedValue(null);

      const res = await app.inject({
        method: 'GET',
        url: '/teams/non-existent',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(404);
    });

    it('returns 404 for cross-org team', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      // Team belongs to a different org
      mockPrisma.team.findUnique = jest.fn().mockResolvedValue({
        id: 'team-other',
        organizationId: 'org-other',
        name: 'Other Team',
        _count: { members: 1 },
      });

      const res = await app.inject({
        method: 'GET',
        url: '/teams/team-other',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(404);
    });

    it('returns 401 unauthenticated', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/teams/team-1',
      });

      expect(res.statusCode).toBe(401);
    });
  });

  // -----------------------------------------------------------------------
  // DELETE /teams/:id
  // -----------------------------------------------------------------------
  describe('DELETE /teams/:id', () => {
    it('deletes team when auth + role allows', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      mockPrisma.team.findUnique = jest.fn().mockResolvedValue({
        id: 'team-1',
        organizationId: 'org-1',
        name: 'Engineering',
        _count: { members: 0 },
      });
      mockPrisma.team.delete = jest.fn().mockResolvedValue({ id: 'team-1' });

      const res = await app.inject({
        method: 'DELETE',
        url: '/teams/team-1',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.deleted).toBe(true);
    });

    it('returns 403 for DEVELOPER role', async () => {
      const accessToken = signToken(app, { role: 'DEVELOPER' });
      mockActiveMember({ role: { name: 'DEVELOPER' } });

      const res = await app.inject({
        method: 'DELETE',
        url: '/teams/team-1',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(403);
    });

    it('rejects deleting Default team', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      mockPrisma.team.findUnique = jest.fn().mockResolvedValue({
        id: 'team-default',
        organizationId: 'org-1',
        name: 'Default',
        _count: { members: 1 },
      });

      const res = await app.inject({
        method: 'DELETE',
        url: '/teams/team-default',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.code).toBe('VALIDATION_ERROR');
    });

    it('returns 404 for non-existent team', async () => {
      const accessToken = signToken(app);
      mockActiveMember();

      mockPrisma.team.findUnique = jest.fn().mockResolvedValue(null);

      const res = await app.inject({
        method: 'DELETE',
        url: '/teams/non-existent',
        cookies: { pulseops_access: accessToken },
      });

      expect(res.statusCode).toBe(404);
    });

    it('returns 401 unauthenticated', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: '/teams/team-1',
      });

      expect(res.statusCode).toBe(401);
    });
  });
});
