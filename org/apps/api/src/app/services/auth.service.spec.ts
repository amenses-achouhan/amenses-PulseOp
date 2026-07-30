import { AuthService } from './auth.service';
import { AppError } from '../utils/errors';

// ---------------------------------------------------------------------------
// Mock env — jest.mock() is hoisted above import, so this runs before the
// service module loads and reads the real env.ts.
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
// Mock crypto so we don't do real argon2 hashing.
// We need jest.fn() references so individual tests can override return values
// (e.g. verifyPassword.mockResolvedValue(true/false)).
// ---------------------------------------------------------------------------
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
// Mock email service to prevent real HTTP calls.
// ---------------------------------------------------------------------------
jest.mock('./email.service', () => {
  const mockEmailService = {
    sendVerificationEmail: jest.fn().mockResolvedValue({ accepted: true }),
    sendInvitationEmail: jest.fn().mockResolvedValue({ accepted: true }),
    sendPasswordResetEmail: jest.fn().mockResolvedValue({ accepted: true }),
  };
  return { emailService: mockEmailService };
});

// ---------------------------------------------------------------------------
// Prisma mock helpers
// ---------------------------------------------------------------------------
type MockModel = Record<string, jest.Mock>;

function model(methods: Record<string, jest.Mock>): MockModel {
  return methods;
}

interface MockPrisma {
  $transaction: jest.Mock;
  organization: MockModel & { create: jest.Mock; findUnique: jest.Mock; findUniqueOrThrow: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
  user: MockModel & { create: jest.Mock; findUnique: jest.Mock; findFirst: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
  role: MockModel & { create: jest.Mock; createMany: jest.Mock; findUnique: jest.Mock; findUniqueOrThrow: jest.Mock; findFirst: jest.Mock; findFirstOrThrow: jest.Mock };
  organizationMember: MockModel & { create: jest.Mock; findFirst: jest.Mock; findFirstOrThrow: jest.Mock; update: jest.Mock };
  emailVerificationToken: MockModel & { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
  session: MockModel & { create: jest.Mock; findUnique: jest.Mock; findFirst: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
  invitation: MockModel & { create: jest.Mock; findUnique: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
  passwordResetToken: MockModel & { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
  team: MockModel & { create: jest.Mock; findUnique: jest.Mock; findFirst: jest.Mock };
  workspaceSettings: MockModel & { create: jest.Mock };
}

/**
 * Create a mock PrismaClient whose $transaction supports both:
 *   callback pattern:  $transaction(async (tx) => { ... })
 *   array pattern:     $transaction([prisma.user.update(...), ...])
 */
function createMockPrisma(): MockPrisma {
  // Break circular reference: declare prisma with placeholder, then fill it in
  const prisma = {} as MockPrisma;

  const tx = jest.fn((arg: any) => {
    if (Array.isArray(arg)) {
      // Array pattern: resolve each operation in parallel
      return Promise.resolve(arg);
    }
    // Callback pattern: invoke the callback with prisma as the tx object
    return arg(prisma);
  });

  prisma.$transaction = tx;
  prisma.organization = model({ create: jest.fn(), findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), findFirst: jest.fn(), update: jest.fn() }) as any;
  prisma.user = model({ create: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn(), updateMany: jest.fn() }) as any;
  prisma.role = model({ create: jest.fn(), createMany: jest.fn(), findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), findFirst: jest.fn(), findFirstOrThrow: jest.fn() }) as any;
  prisma.organizationMember = model({ create: jest.fn(), findFirst: jest.fn(), findFirstOrThrow: jest.fn(), update: jest.fn() }) as any;
  prisma.emailVerificationToken = model({ create: jest.fn(), findUnique: jest.fn(), update: jest.fn() }) as any;
  prisma.session = model({ create: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn(), updateMany: jest.fn() }) as any;
  prisma.invitation = model({ create: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() }) as any;
  prisma.passwordResetToken = model({ create: jest.fn(), findUnique: jest.fn(), update: jest.fn() }) as any;
  prisma.team = model({ create: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn() }) as any;
  prisma.workspaceSettings = model({ create: jest.fn() }) as any;

  return prisma;
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const OWNER_ROLE = {
  id: 'role-owner',
  name: 'OWNER' as const,
  organizationId: 'org-1',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const ADMIN_ROLE = {
  id: 'role-admin',
  name: 'ADMIN' as const,
  organizationId: 'org-1',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const DEV_ROLE = {
  id: 'role-dev',
  name: 'DEVELOPER' as const,
  organizationId: 'org-1',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockOrganization = {
  id: 'org-1',
  name: 'TestOrg',
  slug: 'testorg',
  phone: null,
  status: 'ACTIVE' as const,
  ownerId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockUser = {
  id: 'user-1',
  organizationId: 'org-1',
  name: 'Test User',
  email: 'test@example.com',
  passwordHash: '$argon2id$hashed_password',
  status: 'ACTIVE' as const,
  mustChangePassword: false,
  emailVerifiedAt: new Date(),
  lastLoginAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockMember = {
  id: 'member-1',
  organizationId: 'org-1',
  userId: 'user-1',
  roleId: 'role-owner',
  teamId: null,
  status: 'ACTIVE' as const,
  invitedBy: null,
  joinedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  role: OWNER_ROLE,
  user: mockUser,
};

const mockApp = {
  jwt: {
    sign: jest.fn().mockResolvedValue('mock-access-token'),
  },
} as any;

const mockReply = {
  setCookie: jest.fn().mockReturnThis(),
  clearCookie: jest.fn().mockReturnThis(),
  code: jest.fn().mockReturnThis(),
  send: jest.fn().mockReturnThis(),
} as any;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('AuthService', () => {
  let service: AuthService;
  let prisma: MockPrisma;

  beforeEach(() => {
    prisma = createMockPrisma();
    service = new AuthService(prisma as any);
    jest.clearAllMocks();
  });

  // ========================================================================
  // signupWorkspace
  // ========================================================================
  describe('signupWorkspace()', () => {
    const validInput = {
      organizationName: 'TestOrg',
      workspaceSlug: 'testorg',
      name: 'Test User',
      email: 'test@example.com',
      password: 'Str0ng!Pass',
    };

    it('creates org, roles, user, settings, and verification token', async () => {
      const { hashPassword } = require('../utils/crypto');

      // Inside $transaction: all tx.<model>.<method>() calls use the
      // prisma mock because the transaction mock calls cb(prisma).
      prisma.organization.create.mockResolvedValue({ ...mockOrganization });
      prisma.role.createMany.mockResolvedValue({ count: 5 });
      // tx.role.findUniqueOrThrow is called for OWNER role after createMany
      prisma.role.findUniqueOrThrow.mockResolvedValue(OWNER_ROLE);
      // tx.team.create is called for the default team
      prisma.team.create.mockResolvedValue({ id: 'team-1', name: 'Default', organizationId: 'org-1' });
      prisma.user.create.mockResolvedValue({ ...mockUser });
      prisma.organizationMember.create.mockResolvedValue({
        ...mockMember,
        role: OWNER_ROLE,
      });
      prisma.organization.update.mockResolvedValue({ ...mockOrganization, ownerId: 'user-1' });
      prisma.workspaceSettings.create.mockResolvedValue({ id: 'ws-1' });
      prisma.emailVerificationToken.create.mockResolvedValue({
        id: 'evt-1',
        tokenHash: 'hashed:mock-random-token',
      });

      const result = await service.signupWorkspace(validInput);

      expect(prisma.organization.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ name: 'TestOrg', slug: 'testorg' }),
        })
      );
      expect(prisma.role.createMany).toHaveBeenCalled();
      expect(prisma.role.findUniqueOrThrow).toHaveBeenCalled();
      expect(prisma.team.create).toHaveBeenCalled();
      expect(hashPassword).toHaveBeenCalledWith('Str0ng!Pass');
      expect(result.organization.name).toBe('TestOrg');
      expect(result.user.email).toBe('test@example.com');
    });

    it('rejects duplicate slug with CONFLICT AppError', async () => {
      prisma.organization.create.mockRejectedValue(
        Object.assign(new Error('Unique constraint'), { code: 'P2002' })
      );

      await expect(service.signupWorkspace(validInput)).rejects.toMatchObject({
        code: 'CONFLICT',
        message: expect.stringContaining('already exists'),
      });
    });

    it('propagates non-P2002 errors from $transaction', async () => {
      prisma.organization.create.mockRejectedValue(
        new Error('Database connection lost')
      );

      await expect(service.signupWorkspace(validInput)).rejects.toThrow(
        'Database connection lost'
      );
    });

    it('accepts optional phone number', async () => {
      prisma.organization.create.mockResolvedValue({
        ...mockOrganization,
        phone: '+1234567890',
      });
      prisma.role.createMany.mockResolvedValue({ count: 5 });
      prisma.role.findUniqueOrThrow.mockResolvedValue(OWNER_ROLE);
      prisma.team.create.mockResolvedValue({ id: 'team-1', name: 'Default', organizationId: 'org-1' });
      prisma.user.create.mockResolvedValue({ ...mockUser });
      prisma.organizationMember.create.mockResolvedValue({ ...mockMember, role: OWNER_ROLE });
      prisma.organization.update.mockResolvedValue({ ...mockOrganization, ownerId: 'user-1' });
      prisma.workspaceSettings.create.mockResolvedValue({ id: 'ws-1' });
      prisma.emailVerificationToken.create.mockResolvedValue({
        id: 'evt-1',
        tokenHash: 'hashed:mock-random-token',
      });

      const input = { ...validInput, phone: '+1234567890' };
      await service.signupWorkspace(input);

      expect(prisma.organization.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ phone: '+1234567890' }),
        })
      );
    });
  });

  // ========================================================================
  // verifyEmail
  // ========================================================================
  describe('verifyEmail()', () => {
    it('throws VALIDATION_ERROR when token is invalid', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue(null);

      await expect(service.verifyEmail('bad-token')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Verification token is invalid',
      });
    });

    it('throws VALIDATION_ERROR when token has expired', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue({
        id: 'evt-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 1000),
        user: mockUser,
        organization: mockOrganization,
      });

      await expect(service.verifyEmail('expired-token')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Verification token has expired',
      });
    });

    it('verifies email successfully', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue({
        id: 'evt-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 86_400_000),
        user: { ...mockUser, emailVerifiedAt: null },
        organization: mockOrganization,
      });
      prisma.user.update.mockResolvedValue({ ...mockUser, emailVerifiedAt: new Date() });

      const result = await service.verifyEmail('valid-token');

      expect(prisma.emailVerificationToken.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: expect.any(String) },
          data: { status: 'USED', usedAt: expect.any(Date) },
        })
      );
      expect(result.user.email).toBe('test@example.com');
    });
  });

  // ========================================================================
  // login
  // ========================================================================
  describe('login()', () => {
    const loginInput = {
      organizationSlug: 'testorg',
      email: 'test@example.com',
      password: 'correct-password',
    };

    it('throws NOT_FOUND when workspace does not exist', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);

      await expect(service.login(mockApp, mockReply, loginInput)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });

    it('throws FORBIDDEN when workspace is suspended', async () => {
      prisma.organization.findUnique.mockResolvedValue({ ...mockOrganization, status: 'SUSPENDED' });

      await expect(service.login(mockApp, mockReply, loginInput)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Workspace is not active',
      });
    });

    it('throws NOT_FOUND when user does not exist', async () => {
      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      // login() uses findUnique with organizationId_email compound key
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.login(mockApp, mockReply, loginInput)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });

    it('throws FORBIDDEN when membership is not active', async () => {
      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        memberships: [{ ...mockMember, status: 'SUSPENDED' }],
      });

      await expect(service.login(mockApp, mockReply, loginInput)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Membership is not active',
      });
    });

    it('throws FORBIDDEN when user account is suspended', async () => {
      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        status: 'SUSPENDED',
        memberships: [{ ...mockMember, status: 'ACTIVE' }],
      });

      await expect(service.login(mockApp, mockReply, loginInput)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Account is not active',
      });
    });

    it('throws FORBIDDEN when email is not verified', async () => {
      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        emailVerifiedAt: null,
        memberships: [{ ...mockMember, status: 'ACTIVE' }],
      });

      await expect(service.login(mockApp, mockReply, loginInput)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Email verification is required',
      });
    });

    it('throws VALIDATION_ERROR when password is wrong', async () => {
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockResolvedValue(false);

      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        emailVerifiedAt: new Date(),
        memberships: [{ ...mockMember, status: 'ACTIVE', role: OWNER_ROLE }],
      });

      await expect(service.login(mockApp, mockReply, loginInput)).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Password is incorrect',
      });
    });

    it('succeeds with valid credentials and issues auth cookies', async () => {
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockResolvedValue(true);

      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        memberships: [{ ...mockMember, status: 'ACTIVE', role: OWNER_ROLE }],
      });
      prisma.user.update.mockResolvedValue(mockUser);

      const result = await service.login(mockApp, mockReply, loginInput);

      expect(result.user.email).toBe('test@example.com');
      expect(result.organization.slug).toBe('testorg');
      expect(mockApp.jwt.sign).toHaveBeenCalled();
      expect(prisma.session.create).toHaveBeenCalled();
      expect(mockReply.setCookie).toHaveBeenCalledTimes(2);
    });

    it('throws PASSWORD_CHANGE_REQUIRED when user must change password', async () => {
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockResolvedValue(true);

      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        mustChangePassword: true,
        memberships: [{ ...mockMember, status: 'ACTIVE', role: OWNER_ROLE }],
      });

      await expect(service.login(mockApp, mockReply, loginInput)).rejects.toMatchObject({
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: expect.stringContaining('change your password'),
      });
    });

    it('does not use $transaction (uses direct prisma calls)', async () => {
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockResolvedValue(true);

      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        memberships: [{ ...mockMember, status: 'ACTIVE', role: OWNER_ROLE }],
      });
      prisma.user.update.mockResolvedValue(mockUser);

      await service.login(mockApp, mockReply, loginInput);

      // login() makes direct prisma calls rather than using $transaction
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  // ========================================================================
  // refresh
  // ========================================================================
  describe('refresh()', () => {
    it('throws UNAUTHORIZED when no refresh token', async () => {
      await expect(service.refresh(mockApp, mockReply, undefined)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
        message: 'Refresh token is required',
      });
    });

    it('throws UNAUTHORIZED when session is invalid or expired', async () => {
      prisma.session.findUnique.mockResolvedValue(null);

      await expect(service.refresh(mockApp, mockReply, 'bad-token')).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
        message: 'Refresh session is invalid',
      });
    });

    it('throws UNAUTHORIZED when session user is not active', async () => {
      prisma.session.findUnique.mockResolvedValue({
        id: 'session-1',
        userId: 'user-1',
        organizationId: 'org-1',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 86_400_000),
        user: { ...mockUser, status: 'SUSPENDED' },
        organization: { ...mockOrganization, status: 'ACTIVE' },
      });

      await expect(service.refresh(mockApp, mockReply, 'token')).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    });

    it('succeeds with a valid session', async () => {
      prisma.session.findUnique.mockResolvedValue({
        id: 'session-1',
        userId: 'user-1',
        organizationId: 'org-1',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 86_400_000),
        user: { ...mockUser, status: 'ACTIVE' },
        organization: { ...mockOrganization, status: 'ACTIVE' },
      });
      prisma.organizationMember.findFirstOrThrow.mockResolvedValue({
        ...mockMember,
        role: OWNER_ROLE,
      });

      const result = await service.refresh(mockApp, mockReply, 'valid-token');

      expect(result).toEqual({ refreshed: true });
      expect(prisma.session.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'session-1' },
          data: { status: 'REVOKED', revokedAt: expect.any(Date) },
        })
      );
      expect(prisma.session.create).toHaveBeenCalled();
      expect(mockApp.jwt.sign).toHaveBeenCalled();
      expect(mockReply.setCookie).toHaveBeenCalledTimes(2);
    });

    it('throws PASSWORD_CHANGE_REQUIRED when session user must change password', async () => {
      prisma.session.findUnique.mockResolvedValue({
        id: 'session-1',
        userId: 'user-1',
        organizationId: 'org-1',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 86_400_000),
        user: { ...mockUser, status: 'ACTIVE', mustChangePassword: true },
        organization: { ...mockOrganization, status: 'ACTIVE' },
      });

      await expect(service.refresh(mockApp, mockReply, 'token')).rejects.toMatchObject({
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
    });

    it('throws UNAUTHORIZED when session user is DEACTIVATED', async () => {
      prisma.session.findUnique.mockResolvedValue({
        id: 'session-1',
        userId: 'user-1',
        organizationId: 'org-1',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 86_400_000),
        user: { ...mockUser, status: 'DEACTIVATED' },
        organization: { ...mockOrganization, status: 'ACTIVE' },
      });

      await expect(service.refresh(mockApp, mockReply, 'token')).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    });
  });

  // ========================================================================
  // logout
  // ========================================================================
  describe('logout()', () => {
    it('revokes session and clears cookies', async () => {
      const result = await service.logout(mockReply, 'refresh-token');

      expect(result).toEqual({ loggedOut: true });
      expect(prisma.session.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { refreshTokenHash: expect.any(String), status: 'ACTIVE' },
          data: { status: 'REVOKED', revokedAt: expect.any(Date) },
        })
      );
      expect(mockReply.clearCookie).toHaveBeenCalledTimes(2);
    });

    it('no-ops when no refresh token provided', async () => {
      const result = await service.logout(mockReply, undefined);

      expect(result).toEqual({ loggedOut: true });
      expect(prisma.session.updateMany).not.toHaveBeenCalled();
      expect(mockReply.clearCookie).toHaveBeenCalledTimes(2);
    });
  });

  // ========================================================================
  // createInvitation
  // ========================================================================
  describe('createInvitation()', () => {
    const inviteInput = {
      organizationId: 'org-1',
      createdBy: 'user-1',
      email: 'invitee@example.com',
      role: 'DEVELOPER' as const,
    };

    it('creates user, member, invitation, and sends email', async () => {
      // Inside $transaction, tx.organization.findUniqueOrThrow,
      // tx.role.findUniqueOrThrow, and tx.team.findFirst are called
      // (team.findFirst with name: DEFAULT_TEAM_NAME when no teamId provided).
      prisma.organization.findUniqueOrThrow.mockResolvedValue(mockOrganization);
      prisma.role.findUniqueOrThrow.mockResolvedValue(DEV_ROLE);
      prisma.team.findFirst.mockResolvedValue({
        id: 'default-team',
        name: 'Default',
        organizationId: 'org-1',
      });
      prisma.user.create.mockResolvedValue({
        ...mockUser,
        id: 'new-user',
        email: 'invitee@example.com',
      });
      prisma.organizationMember.create.mockResolvedValue({ ...mockMember, id: 'new-member' });
      prisma.invitation.create.mockResolvedValue({
        id: 'inv-1',
        inviteTokenHash: 'hashed:mock-random-token',
        expiresAt: new Date(Date.now() + 72 * 3600_000),
        status: 'PENDING',
      });
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        id: 'new-user',
        email: 'invitee@example.com',
        status: 'INVITED',
      });

      const result = await service.createInvitation(inviteInput);

      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ email: 'invitee@example.com' }),
        })
      );
      const { emailService } = require('./email.service');
      expect(emailService.sendInvitationEmail).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'invitee@example.com' })
      );
      expect(result.user.email).toBe('invitee@example.com');
      expect(result.invitation.status).toBe('PENDING');
    });

    it('finds team by teamId when provided', async () => {
      prisma.organization.findUniqueOrThrow.mockResolvedValue(mockOrganization);
      prisma.role.findUniqueOrThrow.mockResolvedValue(DEV_ROLE);
      prisma.team.findUnique.mockResolvedValue({ id: 'team-1', name: 'Alpha', organizationId: 'org-1' });
      prisma.team.findFirst.mockResolvedValue(null); // fallback for default team path (unused here)
      prisma.user.create.mockResolvedValue({
        ...mockUser,
        id: 'new-user',
        email: 'invitee@example.com',
      });
      prisma.organizationMember.create.mockResolvedValue({ ...mockMember, id: 'new-member' });
      prisma.invitation.create.mockResolvedValue({
        id: 'inv-1',
        inviteTokenHash: 'hashed:mock-random-token',
        expiresAt: new Date(Date.now() + 72 * 3600_000),
        status: 'PENDING',
      });
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        id: 'new-user',
        email: 'invitee@example.com',
        status: 'INVITED',
      });

      await service.createInvitation({ ...inviteInput, teamId: 'team-1' });

      // When teamId is provided, the service uses findUnique (not findFirst)
      expect(prisma.team.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'team-1' } })
      );
    });

    it('propagates Prisma errors (e.g. duplicate email)', async () => {
      prisma.organization.findUniqueOrThrow.mockResolvedValue(mockOrganization);
      prisma.role.findUniqueOrThrow.mockResolvedValue(DEV_ROLE);
      prisma.team.findFirst.mockResolvedValue(null);
      prisma.user.create.mockRejectedValue(
        Object.assign(new Error('Unique constraint'), { code: 'P2002' })
      );

      await expect(service.createInvitation(inviteInput)).rejects.toThrow();
    });

    it('throws VALIDATION_ERROR when specified teamId does not exist', async () => {
      prisma.organization.findUniqueOrThrow.mockResolvedValue(mockOrganization);
      prisma.role.findUniqueOrThrow.mockResolvedValue(DEV_ROLE);
      // team.findUnique returns null for non-existent teamId
      prisma.team.findUnique.mockResolvedValue(null);

      await expect(
        service.createInvitation({ ...inviteInput, teamId: 'non-existent-team' })
      ).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Specified team not found',
      });
    });
  });

  // ========================================================================
  // getInvitation
  // ========================================================================
  describe('getInvitation()', () => {
    it('throws VALIDATION_ERROR for invalid invitation', async () => {
      prisma.invitation.findUnique.mockResolvedValue(null);

      await expect(service.getInvitation('bad-token')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Invitation is invalid',
      });
    });

    it('throws VALIDATION_ERROR for expired invitation', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 1000),
        user: mockUser,
        organization: mockOrganization,
      });

      await expect(service.getInvitation('expired-token')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Invitation has expired',
      });
    });

    it('returns invitation details for valid token', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 86_400_000),
        inviteTokenHash: 'hashed:valid-token',
        user: mockUser,
        organization: mockOrganization,
        createdBy: 'user-1',
      });

      const result = await service.getInvitation('valid-token');

      expect(result.email).toBe('test@example.com');
      expect(result.organizationName).toBe('TestOrg');
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(result.mustChangePassword).toBe(false);
    });
  });

  // ========================================================================
  // completeInvitation
  // ========================================================================
  describe('completeInvitation()', () => {
    const completeInput = {
      token: 'valid-token',
      temporaryPassword: 'Temp0rary!Pass',
      newPassword: 'NewStr0ng!Pass',
    };

    it('throws VALIDATION_ERROR for invalid invitation', async () => {
      prisma.invitation.findUnique.mockResolvedValue(null);

      await expect(service.completeInvitation(mockApp, mockReply, completeInput)).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Invitation is invalid',
      });
    });

    it('throws VALIDATION_ERROR for expired invitation', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 1000),
        user: mockUser,
        organization: mockOrganization,
      });

      await expect(service.completeInvitation(mockApp, mockReply, completeInput)).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Invitation has expired',
      });
    });

    it('throws VALIDATION_ERROR when temporary password is wrong', async () => {
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockResolvedValue(false);

      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 86_400_000),
        user: { ...mockUser, mustChangePassword: true, passwordHash: '$argon2id$hashed_password' },
        organization: mockOrganization,
        createdBy: 'user-1',
      });

      await expect(service.completeInvitation(mockApp, mockReply, completeInput)).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Temporary password is incorrect',
      });
    });

    it('completes invitation and issues auth cookies', async () => {
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockResolvedValue(true);

      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        organizationId: 'org-1',
        userId: 'user-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 86_400_000),
        user: { ...mockUser, mustChangePassword: true, passwordHash: '$argon2id$hashed_password' },
        organization: mockOrganization,
        createdBy: 'user-1',
      });

      // Inside $transaction: tx.user.update, tx.organizationMember.update, tx.invitation.update
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        mustChangePassword: false,
      });
      prisma.organizationMember.update.mockResolvedValue({
        ...mockMember,
        role: OWNER_ROLE,
      });
      prisma.invitation.update.mockResolvedValue({
        id: 'inv-1',
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      });

      const result = await service.completeInvitation(mockApp, mockReply, completeInput);

      expect(result.user.email).toBe('test@example.com');
      expect(mockApp.jwt.sign).toHaveBeenCalled();
    });
  });

  // ========================================================================
  // resendInvitation
  // ========================================================================
  describe('resendInvitation()', () => {
    it('throws CONFLICT for invalid invitation', async () => {
      // resendInvitation uses findFirst, not findUnique
      prisma.invitation.findFirst.mockResolvedValue(null);

      await expect(service.resendInvitation('inv-1', 'org-1')).rejects.toMatchObject({
        code: 'CONFLICT',
        message: 'Invitation cannot be resent',
      });
    });

    it('throws CONFLICT for expired invitation', async () => {
      prisma.invitation.findFirst.mockResolvedValue({
        id: 'inv-1',
        status: 'ACCEPTED',
        expiresAt: new Date(Date.now() + 86_400_000),
        resendCount: 0,
        user: mockUser,
        organization: mockOrganization,
      });

      await expect(service.resendInvitation('inv-1', 'org-1')).rejects.toMatchObject({
        code: 'CONFLICT',
        message: 'Invitation cannot be resent',
      });
    });

    it('throws CONFLICT when resend limit reached', async () => {
      prisma.invitation.findFirst.mockResolvedValue({
        id: 'inv-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 86_400_000),
        resendCount: 3,
        user: mockUser,
        organization: mockOrganization,
      });

      await expect(service.resendInvitation('inv-1', 'org-1')).rejects.toMatchObject({
        code: 'CONFLICT',
        message: 'Invitation resend limit reached',
      });
    });

    it('resends invitation and updates token', async () => {
      prisma.invitation.findFirst.mockResolvedValue({
        id: 'inv-1',
        organizationId: 'org-1',
        userId: 'user-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 86_400_000),
        resendCount: 0,
        user: mockUser,
        organization: mockOrganization,
      });

      // Inside $transaction: tx.user.update, tx.invitation.update
      // These use the same prisma mock since tx = prisma
      prisma.user.update.mockResolvedValue({ ...mockUser, status: 'INVITED', mustChangePassword: true });
      prisma.invitation.update.mockResolvedValue({
        id: 'inv-1',
        inviteTokenHash: 'hashed:mock-random-token-2',
        expiresAt: new Date(Date.now() + 72 * 3600_000),
        resendCount: 1,
      });

      const result = await service.resendInvitation('inv-1', 'org-1');

      expect(prisma.invitation.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'inv-1' },
          data: expect.objectContaining({ resendCount: { increment: 1 } }),
        })
      );
      const { emailService } = require('./email.service');
      expect(emailService.sendInvitationEmail).toHaveBeenCalled();
      expect(result.email).toEqual({ accepted: true });
      expect(result.invitation.id).toBe('inv-1');
    });
  });

  // ========================================================================
  // forgotPassword
  // ========================================================================
  describe('forgotPassword()', () => {
    const forgotInput = { organizationSlug: 'testorg', email: 'test@example.com' };

    it('silently returns accepted when organization does not exist', async () => {
      // The service returns { accepted: true } to prevent email enumeration
      prisma.organization.findUnique.mockResolvedValue(null);

      const result = await service.forgotPassword(forgotInput);

      expect(result).toEqual({ accepted: true });
    });

    it('silently returns accepted when user does not exist', async () => {
      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      prisma.user.findUnique.mockResolvedValue(null);

      const result = await service.forgotPassword(forgotInput);

      expect(result).toEqual({ accepted: true });
    });

    it('creates reset token and sends email when user exists', async () => {
      prisma.organization.findUnique.mockResolvedValue(mockOrganization);
      prisma.user.findUnique.mockResolvedValue({ ...mockUser, status: 'ACTIVE' });
      prisma.passwordResetToken.create.mockResolvedValue({
        id: 'prt-1',
        tokenHash: 'hashed:mock-random-token',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 3600_000),
      });

      const result = await service.forgotPassword(forgotInput);

      expect(prisma.passwordResetToken.create).toHaveBeenCalled();
      const { emailService } = require('./email.service');
      expect(emailService.sendPasswordResetEmail).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'test@example.com' })
      );
      expect(result.accepted).toBe(true);
    });
  });

  // ========================================================================
  // resetPassword
  // ========================================================================
  describe('resetPassword()', () => {
    const resetInput = { token: 'valid-token', newPassword: 'NewStr0ng!Pass' };

    it('throws VALIDATION_ERROR for invalid token', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue(null);

      await expect(service.resetPassword(resetInput)).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Password reset token is invalid',
      });
    });

    it('throws VALIDATION_ERROR for expired token', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'prt-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 1000),
        user: mockUser,
      });

      await expect(service.resetPassword(resetInput)).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Password reset token has expired',
      });
    });

    it('throws FORBIDDEN when user is not active', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'prt-1',
        userId: 'user-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 3600_000),
        user: { ...mockUser, status: 'SUSPENDED' },
      });

      await expect(service.resetPassword(resetInput)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Password reset is only available for active users',
      });
    });

    it('resets password, marks token used, and revokes sessions', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'prt-1',
        userId: 'user-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 3600_000),
        user: { ...mockUser, status: 'ACTIVE' },
      });

      // resetPassword uses $transaction([...]) array pattern
      prisma.user.update.mockResolvedValue({ ...mockUser, passwordHash: '$argon2id$new_hash' });
      prisma.passwordResetToken.update.mockResolvedValue({
        id: 'prt-1',
        status: 'USED',
        usedAt: new Date(),
      });
      prisma.session.updateMany.mockResolvedValue({ count: 3 });

      const result = await service.resetPassword(resetInput);

      expect(result).toEqual({ reset: true });
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'user-1' } })
      );
      expect(prisma.passwordResetToken.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'prt-1' }, data: expect.objectContaining({ status: 'USED' }) })
      );
      expect(prisma.session.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1', status: 'ACTIVE' },
          data: { status: 'REVOKED', revokedAt: expect.any(Date) },
        })
      );
    });
  });

  // ========================================================================
  // changePassword
  // ========================================================================
  describe('changePassword()', () => {
    it('throws NOT_FOUND when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.changePassword('user-1', 'org-1', 'current-pass', 'new-pass')
      ).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'User was not found',
      });
    });

    it('throws FORBIDDEN when account is not active', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...mockUser, status: 'SUSPENDED' });

      await expect(
        service.changePassword('user-1', 'org-1', 'current-pass', 'new-pass')
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Account is not active',
      });
    });

    it('throws VALIDATION_ERROR when current password is wrong', async () => {
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockResolvedValue(false);

      prisma.user.findUnique.mockResolvedValue(mockUser);

      await expect(
        service.changePassword('user-1', 'org-1', 'wrong-pass', 'new-pass')
      ).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Current password is incorrect',
      });
    });

    it('changes password and revokes sessions', async () => {
      const { verifyPassword } = require('../utils/crypto');
      verifyPassword.mockResolvedValue(true);

      prisma.user.findUnique.mockResolvedValue(mockUser);

      // changePassword uses $transaction([...]) array pattern
      prisma.user.update.mockResolvedValue({ ...mockUser, passwordHash: '$argon2id$new_hash' });
      prisma.session.updateMany.mockResolvedValue({ count: 2 });

      const result = await service.changePassword(
        'user-1',
        'org-1',
        'current-pass',
        'new-pass'
      );

      expect(result).toEqual({ changed: true });
      expect(prisma.session.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1', status: 'ACTIVE' },
          data: { status: 'REVOKED', revokedAt: expect.any(Date) },
        })
      );
    });
  });
});
