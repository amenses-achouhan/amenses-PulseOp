import * as crypto from 'crypto';
import { SessionReuseDetected, InvalidCredentialsException } from '../errors/auth-errors';
import { ISessionRepository } from './session.repository';

export interface CreateSessionResult {
  sessionId: string;
  refreshToken: string;
}

export interface RotateSessionResult {
  newRefreshToken: string;
}

export class SessionService {
  constructor(private readonly sessionRepository: ISessionRepository) {}

  /**
   * Create new session for given user + tenant.
   *
   * Generates cryptographically random secret (crypto.randomBytes),
   * builds refreshToken as `${sessionId}.${secret}`,
   * hashes only secret portion (SHA-256) before writing it to
   * the Session row's `token` column, sets `expiresAt` 7 days out.
   */
  async createSession(
    userId: string,
    tenantId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<CreateSessionResult> {
    const sessionId = crypto.randomUUID();
    const secret = crypto.randomBytes(48).toString('hex');
    const hash = crypto.createHash('sha256').update(secret).digest('hex');

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.sessionRepository.create({
      id: sessionId,
      userId,
      tenantId,
      token: hash,
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ?? null,
      expiresAt,
    });

    return { sessionId, refreshToken: `${sessionId}.${secret}` };
  }

  private parseRefreshToken(
    presentedRefreshToken: string,
  ): { sessionId: string; secret: string } {
    const lastDot = presentedRefreshToken.lastIndexOf('.');
    if (lastDot === -1 || lastDot === 0 || lastDot === presentedRefreshToken.length - 1) {
      throw new InvalidCredentialsException('Invalid refresh token format');
    }
    return {
      sessionId: presentedRefreshToken.substring(0, lastDot),
      secret: presentedRefreshToken.substring(lastDot + 1),
    };
  }

  /**
   * Rotate refresh token.
   */
  async rotateSession(
    presentedRefreshToken: string,
  ): Promise<RotateSessionResult> {
    const { sessionId, secret } = this.parseRefreshToken(presentedRefreshToken);

    const session = await this.sessionRepository.findById(sessionId);

    if (!session) {
      throw new InvalidCredentialsException('Session not found or expired');
    }

    const presentedHash = crypto.createHash('sha256').update(secret).digest('hex');

    if (presentedHash !== session.token) {
      // Hash mismatch + session row exists and hasn't been flagged revoked
      // → this IS reuse of already-rotated token.
      await this.revokeAllSessionsForUser(session.userId);
      throw new SessionReuseDetected();
    }

    const newSecret = crypto.randomBytes(48).toString('hex');
    const newHash = crypto.createHash('sha256').update(newSecret).digest('hex');

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.sessionRepository.update(sessionId, {
      token: newHash,
      expiresAt,
    });

    return { newRefreshToken: `${sessionId}.${newSecret}` };
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.sessionRepository.delete(sessionId).catch(() => {
      // Ignore not found errors during revocation
    });
  }

  async revokeAllSessionsForUser(userId: string): Promise<void> {
    await this.sessionRepository.deleteManyByUserId(userId);
  }
}