import { authenticate, assertRole, canInviteRole } from './auth.guard';
import { authCookieNames } from '../config/env';

// ---------------------------------------------------------------------------
// Mock env so we can reference authCookieNames
// ---------------------------------------------------------------------------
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
  },
  cookieSecure: false,
  authCookieNames: {
    access: 'pulseops_access',
    refresh: 'pulseops_refresh',
  },
}));

// ---------------------------------------------------------------------------
// Reusable fixture
// ---------------------------------------------------------------------------
const mockPayload = {
  sub: 'user-1',
  organizationId: 'org-1',
  memberId: 'member-1',
  role: 'ADMIN' as const,
  email: 'admin@example.com',
  iat: Math.floor(Date.now() / 1000),
};

const mockMember = {
  id: 'member-1',
  userId: 'user-1',
  organizationId: 'org-1',
  status: 'ACTIVE',
  role: { name: 'ADMIN' },
  user: { email: 'admin@example.com' },
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('authenticate()', () => {
  function createMocks() {
    const request = {
      cookies: { [authCookieNames.access]: 'valid-jwt' },
      auth: undefined,
    } as any;

    const reply = {
      code: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
    } as any;

    const app = {
      jwt: {
        sign: jest.fn().mockReturnValue('signed-token'),
        verify: jest.fn().mockResolvedValue(mockPayload),
      },
      prisma: {
        organizationMember: {
          findFirst: jest.fn().mockResolvedValue(mockMember),
        },
      },
    } as any;

    return { request, reply, app };
  }

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns 401 when access token cookie is missing', async () => {
    const { request, reply, app } = createMocks();
    request.cookies = {};

    await authenticate(app, request, reply);

    expect(reply.code).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({ error: 'Authentication required' });
  });

  it('returns 401 when JWT verification fails', async () => {
    const { request, reply, app } = createMocks();
    app.jwt.verify.mockRejectedValue(new Error('jwt expired'));

    await authenticate(app, request, reply);

    expect(reply.code).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
  });

  it('returns 401 when token has explicitly expired (sign with expiresIn)', async () => {
    const { request, reply, app } = createMocks();
    const expiredToken = app.jwt.sign({ sub: 'user-1' }, { expiresIn: '0s' });
    request.cookies = { [authCookieNames.access]: expiredToken };
    app.jwt.verify.mockRejectedValue(new Error('jwt expired'));

    await authenticate(app, request, reply);

    expect(reply.code).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
  });

  it('returns 401 when member lookup returns null', async () => {
    const { request, reply, app } = createMocks();
    app.prisma.organizationMember.findFirst.mockResolvedValue(null);

    await authenticate(app, request, reply);

    expect(reply.code).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({ error: 'Session is no longer active' });
  });

  it('sets request.auth on successful authentication', async () => {
    const { request, reply, app } = createMocks();
    app.prisma.organizationMember.findFirst.mockResolvedValue(mockMember);

    await authenticate(app, request, reply);

    expect(request.auth).toEqual({
      userId: 'user-1',
      organizationId: 'org-1',
      memberId: 'member-1',
      role: 'ADMIN',
      email: 'admin@example.com',
    });
    expect(reply.code).not.toHaveBeenCalled();
    expect(reply.send).not.toHaveBeenCalled();
  });

  it('queries member with correct where clause', async () => {
    const { request, reply, app } = createMocks();
    app.jwt.verify.mockResolvedValue(mockPayload);

    await authenticate(app, request, reply);

    expect(app.prisma.organizationMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'member-1',
          userId: 'user-1',
          organizationId: 'org-1',
          status: 'ACTIVE',
          organization: { status: 'ACTIVE' },
          user: { status: 'ACTIVE' },
        },
      })
    );
  });
});

// ========================================================================
// assertRole
// ========================================================================
describe('assertRole()', () => {
  it('returns 401 when request.auth is not set', () => {
    const request = { auth: undefined } as any;
    const reply = {
      code: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
    } as any;

    const result = assertRole(request, reply, ['ADMIN']);

    expect(result).toBe(false);
    expect(reply.code).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({ error: 'Authentication required' });
  });

  it('returns 403 when role is not in the allowed list', () => {
    const request = { auth: { role: 'DEVELOPER' } } as any;
    const reply = {
      code: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
    } as any;

    const result = assertRole(request, reply, ['ADMIN', 'OWNER']);

    expect(result).toBe(false);
    expect(reply.code).toHaveBeenCalledWith(403);
    expect(reply.send).toHaveBeenCalledWith({ error: 'You do not have access to this resource' });
  });

  it('returns 403 when user role is below the minimum allowed role', () => {
    const request = { auth: { role: 'TECH_LEAD' } } as any;
    const reply = {
      code: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
    } as any;

    const result = assertRole(request, reply, ['ADMIN']);

    expect(result).toBe(false);
    expect(reply.code).toHaveBeenCalledWith(403);
    expect(reply.send).toHaveBeenCalledWith({ error: 'You do not have access to this resource' });
  });

  it('returns true when role is in the allowed list', () => {
    const request = { auth: { role: 'PROJECT_MANAGER' } } as any;
    const reply = {
      code: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
    } as any;

    const result = assertRole(request, reply, ['PROJECT_MANAGER', 'TECH_LEAD']);

    expect(result).toBe(true);
    expect(reply.code).not.toHaveBeenCalled();
    expect(reply.send).not.toHaveBeenCalled();
  });

  it('accepts single-element allowed list', () => {
    const request = { auth: { role: 'OWNER' } } as any;
    const reply = {
      code: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
    } as any;

    expect(assertRole(request, reply, ['OWNER'])).toBe(true);
  });
});

// ========================================================================
// canInviteRole
// ========================================================================
describe('canInviteRole()', () => {
  describe('inviter is OWNER', () => {
    it('can invite OWNER', () => {
      expect(canInviteRole('OWNER', 'OWNER')).toBe(true);
    });

    it('can invite ADMIN', () => {
      expect(canInviteRole('OWNER', 'ADMIN')).toBe(true);
    });

    it('can invite PROJECT_MANAGER', () => {
      expect(canInviteRole('OWNER', 'PROJECT_MANAGER')).toBe(true);
    });

    it('can invite TECH_LEAD', () => {
      expect(canInviteRole('OWNER', 'TECH_LEAD')).toBe(true);
    });

    it('can invite DEVELOPER', () => {
      expect(canInviteRole('OWNER', 'DEVELOPER')).toBe(true);
    });
  });

  describe('inviter is ADMIN', () => {
    it('cannot invite OWNER', () => {
      expect(canInviteRole('ADMIN', 'OWNER')).toBe(false);
    });

    it('cannot invite ADMIN', () => {
      expect(canInviteRole('ADMIN', 'ADMIN')).toBe(false);
    });

    it('can invite PROJECT_MANAGER', () => {
      expect(canInviteRole('ADMIN', 'PROJECT_MANAGER')).toBe(true);
    });

    it('can invite TECH_LEAD', () => {
      expect(canInviteRole('ADMIN', 'TECH_LEAD')).toBe(true);
    });

    it('can invite DEVELOPER', () => {
      expect(canInviteRole('ADMIN', 'DEVELOPER')).toBe(true);
    });
  });

  describe('inviter is PROJECT_MANAGER or lower', () => {
    it('PROJECT_MANAGER cannot invite any role', () => {
      expect(canInviteRole('PROJECT_MANAGER', 'DEVELOPER')).toBe(false);
      expect(canInviteRole('PROJECT_MANAGER', 'TECH_LEAD')).toBe(false);
      expect(canInviteRole('PROJECT_MANAGER', 'PROJECT_MANAGER')).toBe(false);
    });

    it('TECH_LEAD cannot invite any role', () => {
      expect(canInviteRole('TECH_LEAD', 'DEVELOPER')).toBe(false);
    });

    it('DEVELOPER cannot invite any role', () => {
      expect(canInviteRole('DEVELOPER', 'DEVELOPER')).toBe(false);
    });
  });
});
