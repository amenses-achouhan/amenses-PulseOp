import Fastify, { type FastifyInstance } from 'fastify';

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

jest.mock('../utils/crypto', () => ({
  hashPassword: jest.fn(),
  verifyPassword: jest.fn(),
  hashToken: jest.fn().mockImplementation((token: string) => `hashed:${token}`),
  normalizeEmail: jest.fn(),
  randomToken: jest.fn(),
  randomTemporaryPassword: jest.fn(),
  addHours: jest.fn(),
  addMinutes: jest.fn(),
  addSeconds: jest.fn(),
  slugify: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Helper: create a minimal mock-Prisma object
// ---------------------------------------------------------------------------
type MockModel = Record<string, jest.Mock>;

function model(methods: Record<string, jest.Mock>): MockModel {
  return methods;
}

function createMockPrisma() {
  const prisma: Record<string, any> = {};

  const addModel = (name: string, methods: Record<string, jest.Mock>) => {
    prisma[name] = model(methods);
  };

  addModel('organization', {
    findUnique: jest.fn(),
  });

  addModel('user', {
    findUnique: jest.fn(),
  });

  addModel('invitation', {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
  });

  return prisma;
}

// ---------------------------------------------------------------------------
// Helper: build a Fastify server with mocked Prisma and invitation routes
// ---------------------------------------------------------------------------
async function buildTestApp(): Promise<FastifyInstance> {
  const server = Fastify();

  // Decorate with mocked prisma
  mockPrisma = createMockPrisma();
  server.decorate('prisma', mockPrisma);

  // Register invitation routes
  const invitationRoutes = (await import('./invitations')).default;
  await server.register(invitationRoutes);

  return server;
}

// ---------------------------------------------------------------------------
// Integration tests
// ---------------------------------------------------------------------------
describe('Invitation Routes (integration)', () => {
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
  // GET /invitations/:token
  // -----------------------------------------------------------------------
  describe('GET /invitations/:token', () => {
    it('returns invitation details for valid token', async () => {
      const futureDate = new Date(Date.now() + 86400_000);
      mockPrisma.invitation.findUnique = jest.fn().mockResolvedValue({
        id: 'invite-1',
        status: 'PENDING',
        expiresAt: futureDate,
        user: {
          email: 'newuser@test.com',
          name: 'New User',
          mustChangePassword: true,
        },
        organization: {
          name: 'TestOrg',
        },
      });

      const res = await app.inject({
        method: 'GET',
        url: '/invitations/valid-token-16-chars!!',
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.email).toBe('newuser@test.com');
      expect(body.organizationName).toBe('TestOrg');
    });

    it('returns 400 for invalid token', async () => {
      mockPrisma.invitation.findUnique = jest.fn().mockResolvedValue(null);

      const res = await app.inject({
        method: 'GET',
        url: '/invitations/valid-token-16-chars!!',
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 for expired invitation', async () => {
      const pastDate = new Date(Date.now() - 86400_000);
      mockPrisma.invitation.findUnique = jest.fn().mockResolvedValue({
        id: 'invite-1',
        status: 'PENDING',
        expiresAt: pastDate,
        user: { email: 'newuser@test.com', name: 'New User' },
        organization: { name: 'TestOrg' },
      });
      mockPrisma.invitation.update = jest.fn().mockResolvedValue({});

      const res = await app.inject({
        method: 'GET',
        url: '/invitations/valid-token-16-chars!!',
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 when token parameter is too short', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/invitations/short',
      });

      expect(res.statusCode).toBe(400);
    });
  });
});
