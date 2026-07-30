import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PrismaClient, RoleName } from '@prisma/client';
import { AppError } from '../utils/errors';
import { authCookieNames, cookieSecure, env } from '../config/env';
import { emailService } from './email.service';
import {
  addHours,
  addMinutes,
  addSeconds,
  hashPassword,
  hashToken,
  normalizeEmail,
  randomTemporaryPassword,
  randomToken,
  slugify,
  verifyPassword,
} from '../utils/crypto';

type JwtInput = {
  userId: string;
  organizationId: string;
  memberId: string;
  role: RoleName;
  email: string;
};

const DEFAULT_TEAM_NAME = 'Default';

const defaultRoles: RoleName[] = [
  'OWNER',
  'ADMIN',
  'PROJECT_MANAGER',
  'TECH_LEAD',
  'DEVELOPER',
];

function publicUser(user: {
  id: string;
  name: string | null;
  email: string;
  status: string;
  mustChangePassword: boolean;
  emailVerifiedAt: Date | null;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    emailVerified: Boolean(user.emailVerifiedAt),
  };
}

export class AuthService {
  constructor(private prisma: PrismaClient) {}

  async signupWorkspace(input: {
    organizationName: string;
    workspaceSlug: string;
    name?: string;
    email: string;
    password: string;
    phone?: string;
  }) {
    const email = normalizeEmail(input.email);
    const slug = slugify(input.workspaceSlug);
    const passwordHash = await hashPassword(input.password);
    const verificationToken = randomToken();
    const verificationHash = hashToken(verificationToken);

    let result: any;
    try {
      result = await this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: input.organizationName.trim(),
          slug,
          phone: input.phone?.trim() || null,
        },
      });

      await tx.role.createMany({
        data: defaultRoles.map((name) => ({
          organizationId: organization.id,
          name,
        })),
      });

      const [ownerRole, defaultTeam] = await Promise.all([
        tx.role.findUniqueOrThrow({
          where: {
            organizationId_name: {
              organizationId: organization.id,
              name: 'OWNER',
            },
          },
        }),
        tx.team.create({
          data: {
            organizationId: organization.id,
            name: DEFAULT_TEAM_NAME,
          },
        }),
      ]);

      const user = await tx.user.create({
        data: {
          organizationId: organization.id,
          name: input.name?.trim() || null,
          email,
          passwordHash,
          status: 'ACTIVE',
          mustChangePassword: false,
        },
      });

      const member = await tx.organizationMember.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          roleId: ownerRole.id,
          teamId: defaultTeam.id,
          status: 'ACTIVE',
          joinedAt: new Date(),
        },
      });

      await tx.organization.update({
        where: { id: organization.id },
        data: { ownerId: user.id },
      });

      await tx.workspaceSettings.create({
        data: { organizationId: organization.id },
      });

      await tx.emailVerificationToken.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          tokenHash: verificationHash,
          expiresAt: addHours(env.EMAIL_VERIFICATION_TTL_HOURS),
        },
      });

      return { organization, user, member, role: ownerRole };
      });
    } catch (error: any) {
      // Prisma P2002 = unique constraint violation (duplicate slug or email)
      if (error?.code === 'P2002') {
        throw new AppError('CONFLICT', 'An organization with this slug or email already exists');
      }
      throw error;
    }

    const verificationUrl = `${env.FRONTEND_URL}/verify-email?token=${verificationToken}`;
    const emailResult = await emailService.sendVerificationEmail({
      to: result.user.email,
      name: result.user.name,
      verificationUrl,
    });

    if (!emailResult.delivered) {
      console.warn(`[AuthService] Verification email not delivered to ${result.user.email}: ${emailResult.reason ?? 'unknown'}`);
    }

    return {
      organization: result.organization,
      user: publicUser(result.user),
      memberId: result.member.id,
      email: emailResult,
    };
  }

  async verifyEmail(token: string) {
    const tokenHash = hashToken(token);
    const verification = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
      include: { user: true, organization: true },
    });

    if (!verification || verification.status !== 'PENDING') {
      throw new AppError('VALIDATION_ERROR', 'Verification token is invalid');
    }

    if (verification.expiresAt <= new Date()) {
      await this.prisma.emailVerificationToken.update({
        where: { id: verification.id },
        data: { status: 'EXPIRED' },
      });
      throw new AppError('VALIDATION_ERROR', 'Verification token has expired');
    }

    const user = await this.prisma.$transaction(async (tx) => {
      await tx.emailVerificationToken.update({
        where: { id: verification.id },
        data: { status: 'USED', usedAt: new Date() },
      });

      return tx.user.update({
        where: { id: verification.userId },
        data: { emailVerifiedAt: new Date() },
      });
    });

    return { user: publicUser(user), organization: verification.organization };
  }

  async login(
    app: FastifyInstance,
    reply: FastifyReply,
    input: { organizationSlug: string; email: string; password: string }
  ) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: slugify(input.organizationSlug) },
    });
    if (!organization) {
      throw new AppError('NOT_FOUND', 'Workspace was not found');
    }
    if (organization.status !== 'ACTIVE') {
      throw new AppError('FORBIDDEN', 'Workspace is not active');
    }

    const user = await this.prisma.user.findUnique({
      where: {
        organizationId_email: {
          organizationId: organization.id,
          email: normalizeEmail(input.email),
        },
      },
      include: {
        memberships: {
          where: { organizationId: organization.id },
          include: { role: true },
        },
      },
    });
    if (!user) {
      throw new AppError('NOT_FOUND', 'User was not found');
    }

    const member = user.memberships[0];
    if (!member || member.status !== 'ACTIVE') {
      throw new AppError('FORBIDDEN', 'Membership is not active');
    }
    if (user.status !== 'ACTIVE') {
      throw new AppError('FORBIDDEN', 'Account is not active');
    }
    if (!user.emailVerifiedAt) {
      throw new AppError('FORBIDDEN', 'Email verification is required');
    }

    const ok = await verifyPassword(user.passwordHash, input.password);
    if (!ok) {
      throw new AppError('VALIDATION_ERROR', 'Password is incorrect');
    }

    if (user.mustChangePassword) {
      throw new AppError('PASSWORD_CHANGE_REQUIRED', 'You must change your password before proceeding');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.issueAuthCookies(app, reply, {
      userId: user.id,
      organizationId: organization.id,
      memberId: member.id,
      role: member.role.name,
      email: user.email,
    });

    return {
      user: publicUser(user),
      organization,
      member: { id: member.id, role: member.role.name, status: member.status },
    };
  }

  async refresh(app: FastifyInstance, reply: FastifyReply, refreshToken?: string) {
    if (!refreshToken) {
      throw new AppError('UNAUTHORIZED', 'Refresh token is required');
    }

    const refreshTokenHash = hashToken(refreshToken);
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash },
      include: {
        user: true,
        organization: true,
      },
    });

    if (
      !session ||
      session.status !== 'ACTIVE' ||
      session.expiresAt <= new Date() ||
      session.user.status !== 'ACTIVE' ||
      session.organization.status !== 'ACTIVE'
    ) {
      throw new AppError('UNAUTHORIZED', 'Refresh session is invalid');
    }

    if (session.user.mustChangePassword) {
      throw new AppError('PASSWORD_CHANGE_REQUIRED', 'You must change your password before proceeding');
    }

    const member = await this.prisma.organizationMember.findFirstOrThrow({
      where: {
        userId: session.userId,
        organizationId: session.organizationId,
        status: 'ACTIVE',
      },
      include: { role: true },
    });

    await this.prisma.session.update({
      where: { id: session.id },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });

    await this.issueAuthCookies(app, reply, {
      userId: session.userId,
      organizationId: session.organizationId,
      memberId: member.id,
      role: member.role.name,
      email: session.user.email,
    });

    return { refreshed: true };
  }

  async logout(reply: FastifyReply, refreshToken?: string) {
    if (refreshToken) {
      await this.prisma.session.updateMany({
        where: { refreshTokenHash: hashToken(refreshToken), status: 'ACTIVE' },
        data: { status: 'REVOKED', revokedAt: new Date() },
      });
    }

    this.clearAuthCookies(reply);
    return { loggedOut: true };
  }

  async createInvitation(input: {
    organizationId: string;
    createdBy: string;
    name?: string;
    email: string;
    role: RoleName;
    teamId?: string;
  }) {
    const email = normalizeEmail(input.email);
    const temporaryPassword = randomTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    const inviteToken = randomToken();
    const inviteTokenHash = hashToken(inviteToken);

    const result = await this.prisma.$transaction(async (tx) => {
      const [organization, role, team] = await Promise.all([
        tx.organization.findUniqueOrThrow({
          where: { id: input.organizationId },
        }),
        tx.role.findUniqueOrThrow({
          where: {
            organizationId_name: {
              organizationId: input.organizationId,
              name: input.role,
            },
          },
        }),
        input.teamId
          ? tx.team.findUnique({
              where: { id: input.teamId },
            })
          : tx.team.findFirst({
              where: { organizationId: input.organizationId, name: DEFAULT_TEAM_NAME },
            }),
      ]);

      if (!team) {
        throw new AppError(
          'VALIDATION_ERROR',
          input.teamId
            ? 'Specified team not found'
            : 'Default team not found — contact your administrator'
        );
      }

      const user = await tx.user.create({
        data: {
          organizationId: input.organizationId,
          name: input.name?.trim() || null,
          email,
          passwordHash,
          status: 'PENDING_INVITATION',
          mustChangePassword: true,
        },
      });

      const member = await tx.organizationMember.create({
        data: {
          organizationId: input.organizationId,
          userId: user.id,
          roleId: role.id,
          teamId: team?.id,
          status: 'INVITED',
          invitedBy: input.createdBy,
        },
      });

      const invitation = await tx.invitation.create({
        data: {
          organizationId: input.organizationId,
          userId: user.id,
          createdBy: input.createdBy,
          inviteTokenHash,
          expiresAt: addHours(env.INVITATION_TTL_HOURS),
        },
      });

      return { organization, user, member, role, invitation };
    });

    const acceptUrl = `${env.FRONTEND_URL}/invite/${inviteToken}`;
    const emailResult = await emailService.sendInvitationEmail({
      to: result.user.email,
      name: result.user.name,
      organizationName: result.organization.name,
      temporaryPassword,
      acceptUrl,
    });

    if (!emailResult.delivered) {
      console.warn(`[AuthService] Invitation email not delivered to ${result.user.email}: ${emailResult.reason ?? 'unknown'}`);
    }

    const user = await this.prisma.user.update({
      where: { id: result.user.id },
      data: { status: 'INVITED' },
    });

    return {
      invitation: {
        id: result.invitation.id,
        expiresAt: result.invitation.expiresAt,
        status: result.invitation.status,
      },
      user: publicUser(user),
      member: {
        id: result.member.id,
        status: result.member.status,
        role: result.role.name,
      },
      email: emailResult,
    };
  }

  async getInvitation(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { inviteTokenHash: hashToken(token) },
      include: {
        user: true,
        organization: true,
      },
    });

    if (!invitation || invitation.status !== 'PENDING') {
      throw new AppError('VALIDATION_ERROR', 'Invitation is invalid');
    }
    if (invitation.expiresAt <= new Date()) {
      await this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: 'EXPIRED' },
      });
      throw new AppError('VALIDATION_ERROR', 'Invitation has expired');
    }

    return {
      email: invitation.user.email,
      name: invitation.user.name,
      organizationName: invitation.organization.name,
      expiresAt: invitation.expiresAt,
      mustChangePassword: invitation.user.mustChangePassword,
    };
  }

  async completeInvitation(
    app: FastifyInstance,
    reply: FastifyReply,
    input: {
      token: string;
      temporaryPassword: string;
      newPassword: string;
    }
  ) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { inviteTokenHash: hashToken(input.token) },
      include: {
        user: true,
        organization: true,
      },
    });

    if (!invitation || invitation.status !== 'PENDING') {
      throw new AppError('VALIDATION_ERROR', 'Invitation is invalid');
    }
    if (invitation.expiresAt <= new Date()) {
      throw new AppError('VALIDATION_ERROR', 'Invitation has expired');
    }

    const passwordOk = await verifyPassword(
      invitation.user.passwordHash,
      input.temporaryPassword
    );
    if (!passwordOk) {
      throw new AppError('VALIDATION_ERROR', 'Temporary password is incorrect');
    }

    const newPasswordHash = await hashPassword(input.newPassword);

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: invitation.userId },
        data: {
          passwordHash: newPasswordHash,
          mustChangePassword: false,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
          lastLoginAt: new Date(),
        },
      });

      const member = await tx.organizationMember.update({
        where: {
          organizationId_userId: {
            organizationId: invitation.organizationId,
            userId: invitation.userId,
          },
        },
        data: {
          status: 'ACTIVE',
          joinedAt: new Date(),
        },
        include: { role: true },
      });

      await tx.invitation.update({
        where: { id: invitation.id },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      });

      return { user, member };
    });

    await this.issueAuthCookies(app, reply, {
      userId: result.user.id,
      organizationId: invitation.organizationId,
      memberId: result.member.id,
      role: result.member.role.name,
      email: result.user.email,
    });

    return {
      user: publicUser(result.user),
      organization: invitation.organization,
      member: {
        id: result.member.id,
        role: result.member.role.name,
        status: result.member.status,
      },
    };
  }

  async resendInvitation(invitationId: string, organizationId: string) {
    const existing = await this.prisma.invitation.findFirst({
      where: { id: invitationId, organizationId },
      include: { user: true, organization: true },
    });
    if (!existing || existing.status !== 'PENDING') {
      throw new AppError('CONFLICT', 'Invitation cannot be resent');
    }
    if (existing.resendCount >= 3) {
      throw new AppError('CONFLICT', 'Invitation resend limit reached');
    }

    const temporaryPassword = randomTemporaryPassword();
    const inviteToken = randomToken();
    const [passwordHash, inviteTokenHash] = await Promise.all([
      hashPassword(temporaryPassword),
      Promise.resolve(hashToken(inviteToken)),
    ]);

    const invitation = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          passwordHash,
          status: 'INVITED',
          mustChangePassword: true,
        },
      });

      return tx.invitation.update({
        where: { id: existing.id },
        data: {
          inviteTokenHash,
          expiresAt: addHours(env.INVITATION_TTL_HOURS),
          resendCount: { increment: 1 },
        },
      });
    });

    const acceptUrl = `${env.FRONTEND_URL}/invite/${inviteToken}`;
    const email = await emailService.sendInvitationEmail({
      to: existing.user.email,
      name: existing.user.name,
      organizationName: existing.organization.name,
      temporaryPassword,
      acceptUrl,
    });

    if (!email.delivered) {
      console.warn(`[AuthService] Resend invitation email not delivered to ${existing.user.email}: ${email.reason ?? 'unknown'}`);
    }

    return {
      invitation: {
        id: invitation.id,
        expiresAt: invitation.expiresAt,
        resendCount: invitation.resendCount,
      },
      email,
    };
  }

  async forgotPassword(input: { organizationSlug: string; email: string }) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: slugify(input.organizationSlug) },
    });
    if (!organization) {
      return { accepted: true };
    }

    const user = await this.prisma.user.findUnique({
      where: {
        organizationId_email: {
          organizationId: organization.id,
          email: normalizeEmail(input.email),
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      return { accepted: true };
    }

    const resetToken = randomToken();
    await this.prisma.passwordResetToken.create({
      data: {
        organizationId: organization.id,
        userId: user.id,
        tokenHash: hashToken(resetToken),
        expiresAt: addMinutes(env.PASSWORD_RESET_TTL_MINUTES),
      },
    });

    const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${resetToken}`;
    const email = await emailService.sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
    });

    if (!email.delivered) {
      console.warn(`[AuthService] Password reset email not delivered to ${user.email}: ${email.reason ?? 'unknown'}`);
    }

    return { accepted: true, email };
  }

  async resetPassword(input: { token: string; newPassword: string }) {
    const tokenHash = hashToken(input.token);
    const reset = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!reset || reset.status !== 'PENDING') {
      throw new AppError('VALIDATION_ERROR', 'Password reset token is invalid');
    }
    if (reset.expiresAt <= new Date()) {
      await this.prisma.passwordResetToken.update({
        where: { id: reset.id },
        data: { status: 'EXPIRED' },
      });
      throw new AppError('VALIDATION_ERROR', 'Password reset token has expired');
    }
    if (reset.user.status !== 'ACTIVE') {
      throw new AppError('FORBIDDEN', 'Password reset is only available for active users');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: reset.userId },
        data: {
          passwordHash: await hashPassword(input.newPassword),
          mustChangePassword: false,
        },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: reset.id },
        data: { status: 'USED', usedAt: new Date() },
      }),
      this.prisma.session.updateMany({
        where: { userId: reset.userId, status: 'ACTIVE' },
        data: { status: 'REVOKED', revokedAt: new Date() },
      }),
    ]);

    return { reset: true };
  }

  async changePassword(
    userId: string,
    organizationId: string,
    currentPassword: string,
    newPassword: string
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId, organizationId },
    });

    if (!user) {
      throw new AppError('NOT_FOUND', 'User was not found');
    }

    if (user.status !== 'ACTIVE') {
      throw new AppError('FORBIDDEN', 'Account is not active');
    }

    const isValid = await verifyPassword(user.passwordHash, currentPassword);
    if (!isValid) {
      throw new AppError('VALIDATION_ERROR', 'Current password is incorrect');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await hashPassword(newPassword) },
      }),
      this.prisma.session.updateMany({
        where: { userId, status: 'ACTIVE' },
        data: { status: 'REVOKED', revokedAt: new Date() },
      }),
    ]);

    return { changed: true };
  }

  private async issueAuthCookies(
    app: FastifyInstance,
    reply: FastifyReply,
    input: JwtInput
  ) {
    const accessToken = await app.jwt.sign(
      {
        sub: input.userId,
        organizationId: input.organizationId,
        memberId: input.memberId,
        role: input.role,
        email: input.email,
      },
      {
        expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
      }
    );
    const refreshToken = randomToken();

    await this.prisma.session.create({
      data: {
        userId: input.userId,
        organizationId: input.organizationId,
        refreshTokenHash: hashToken(refreshToken),
        expiresAt: addSeconds(env.REFRESH_TOKEN_TTL_SECONDS),
      },
    });

    reply
      .setCookie(authCookieNames.access, accessToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: cookieSecure,
        path: '/',
        maxAge: env.ACCESS_TOKEN_TTL_SECONDS,
      })
      .setCookie(authCookieNames.refresh, refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: cookieSecure,
        path: '/',
        maxAge: env.REFRESH_TOKEN_TTL_SECONDS,
      });
  }

  private clearAuthCookies(reply: FastifyReply) {
    reply
      .clearCookie(authCookieNames.access, { path: '/' })
      .clearCookie(authCookieNames.refresh, { path: '/' });
  }
}
