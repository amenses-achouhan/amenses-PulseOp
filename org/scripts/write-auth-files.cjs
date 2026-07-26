const fs = require('fs');
const path = require('path');

const baseDir = path.resolve(__dirname, '..', 'libs/auth');

// Step 1a: argon2.service.ts
const argon2Service = `import * as argon2 from 'argon2';

const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
};

/**
 * Hash a plain text password using argon2id.
 * Never logs or outputs the plain password.
 */
export async function hash(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

/**
 * Verify a plain text password against an argon2id hash.
 */
export async function verify(hashValue: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(hashValue, plainPassword, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}
`;

// Step 2: jwt.service.ts
const jwtService = `import * as jwt from 'jsonwebtoken';
import { TokenExpiredException, InvalidTokenException } from '../errors/auth-errors';

export interface AccessTokenPayload {
  sub: string;
  tid: string;
  sid: string;
  role: string;
  email: string;
}

export interface AccessTokenClaims extends AccessTokenPayload {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

function getAccessSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw new Error('JWT_ACCESS_SECRET environment variable is not set');
  }
  return secret;
}

function getIssuer(): string {
  return process.env.JWT_ISSUER || 'pulseops-local';
}

function getAudience(): string {
  return process.env.JWT_AUDIENCE || 'pulseops-api';
}

/**
 * Sign an access token with the configured secret.
 * Token lifespan: 15 minutes.
 * Automatically attaches iss, aud, iat, and exp claims.
 */
export function signAccessToken(payload: AccessTokenPayload): string {
  const secret = getAccessSecret();
  const issuer = getIssuer();
  const audience = getAudience();

  return jwt.sign(payload, secret, {
    issuer,
    audience,
    expiresIn: '15m',
  });
}

/**
 * Verify an access token and return its decoded claims.
 *
 * @throws TokenExpiredException if the token has expired
 * @throws InvalidTokenException if the signature is invalid or token is malformed
 */
export function verifyAccessToken(token: string): AccessTokenClaims {
  const secret = getAccessSecret();
  const issuer = getIssuer();
  const audience = getAudience();

  try {
    const decoded = jwt.verify(token, secret, {
      issuer,
      audience,
    }) as AccessTokenClaims;
    return decoded;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new TokenExpiredException();
    }
    if (err instanceof jwt.JsonWebTokenError) {
      throw new InvalidTokenException();
    }
    throw err;
  }
}
`;

// Step 3: session.service.ts
const sessionService = `import * as crypto from 'crypto';
import { prisma } from '@pulseops/data-access';
import { SessionReuseDetected, InvalidTokenException } from '../errors/auth-errors';

/**
 * Create a session for a user within a tenant.
 *
 * Generates a secure random secret, formats the refresh token
 * as \`\${sessionId}.\${secret}\`, and stores only the SHA-256 hash
 * of the secret in the Session.token column.
 *
 * @param userId - The user's UUID
 * @param tenantId - The tenant's UUID
 * @param ipAddress - Optional IP address of the client
 * @param userAgent - Optional user agent string
 * @returns The formatted refresh token string: \`\${sessionId}.\${secret}\`
 */
export async function createSession(
  userId: string,
  tenantId: string,
  ipAddress?: string,
  userAgent?: string,
): Promise<string> {
  const sessionId = crypto.randomUUID();
  const secret = crypto.randomBytes(48).toString('hex');
  const hash = crypto.createHash('sha256').update(secret).digest('hex');

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // 7 days from now

  await prisma.session.create({
    data: {
      id: sessionId,
      userId,
      tenantId,
      token: hash,
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ?? null,
      expiresAt,
    },
  });

  return \`\${sessionId}.\${secret}\`;
}

/**
 * Parse a presented refresh token into session ID and secret.
 */
function parseRefreshToken(presentedRefreshToken: string): { sessionId: string; secret: string } {
  const lastDot = presentedRefreshToken.lastIndexOf('.');
  if (lastDot === -1 || lastDot === 0 || lastDot === presentedRefreshToken.length - 1) {
    throw new InvalidTokenException('Invalid refresh token format');
  }
  return {
    sessionId: presentedRefreshToken.substring(0, lastDot),
    secret: presentedRefreshToken.substring(lastDot + 1),
  };
}

/**
 * Rotate a session by validating the presented refresh token,
 * then issuing a new one while invalidating the old.
 *
 * --- REUSE DETECTION LOGIC ---
 * The session ID is embedded in the refresh token (\`\${sessionId}.\${secret}\`) so that
 * when a client presents a refresh token, we can deterministically look up the session
 * row by its ID. If the stored token hash does NOT match the presented secret's hash,
 * and the session row EXISTS, it means someone else has already rotated this session
 * (i.e., the token was reused). In that case, we immediately revoke ALL sessions
 * for the user and throw SessionReuseDetected.
 *
 * @param presentedRefreshToken - The refresh token string to rotate
 * @returns A new refresh token string
 * @throws InvalidTokenException if no session row is found
 * @throws SessionReuseDetected if token reuse is detected
 */
export async function rotateSession(presentedRefreshToken: string): Promise<string> {
  const { sessionId, secret } = parseRefreshToken(presentedRefreshToken);

  const session = await prisma.session.findUnique({
    where: { id: sessionId },
  });

  if (!session) {
    throw new InvalidTokenException('Session not found');
  }

  const presentedHash = crypto.createHash('sha256').update(secret).digest('hex');

  if (presentedHash !== session.token) {
    // Token mismatch and session exists = reuse detected
    // Revoke ALL sessions for this user immediately
    await revokeAllSessionsForUser(session.userId);
    throw new SessionReuseDetected();
  }

  // Token is valid — generate new secret and update
  const newSecret = crypto.randomBytes(48).toString('hex');
  const newHash = crypto.createHash('sha256').update(newSecret).digest('hex');

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  await prisma.session.update({
    where: { id: sessionId },
    data: {
      token: newHash,
      expiresAt,
    },
  });

  return \`\${sessionId}.\${newSecret}\`;
}

/**
 * Revoke a single session by its ID.
 */
export async function revokeSession(sessionId: string): Promise<void> {
  await prisma.session.delete({
    where: { id: sessionId },
  }).catch(() => {
    // If session doesn't exist, that's fine
  });
}

/**
 * Revoke all sessions for a specific user.
 */
export async function revokeAllSessionsForUser(userId: string): Promise<void> {
  await prisma.session.deleteMany({
    where: { userId },
  });
}
`;

const indexPath = `export * from './password/argon2.service';
export * from './jwt/jwt.service';
export * from './session/session.service';
export * from './errors/auth-errors';
`;

// Write all files
fs.writeFileSync(path.join(baseDir, 'src', 'password', 'argon2.service.ts'), argon2Service, 'utf-8');
fs.writeFileSync(path.join(baseDir, 'src', 'jwt', 'jwt.service.ts'), jwtService, 'utf-8');
fs.writeFileSync(path.join(baseDir, 'src', 'session', 'session.service.ts'), sessionService, 'utf-8');
fs.writeFileSync(path.join(baseDir, 'src', 'index.ts'), indexPath, 'utf-8');

console.log('Auth library source files written successfully.');