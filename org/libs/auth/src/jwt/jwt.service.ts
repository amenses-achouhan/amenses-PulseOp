import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import {
  InvalidCredentialsException,
  TokenExpiredException,
} from '../errors/auth-errors';

export interface AccessTokenPayload {
  sub: string;
  tid: string;
  sid: string;
  role: string;
  email: string;
}

interface JwtConfig {
  secret: string;
  issuer: string;
  audience: string;
}

export const ACCESS_TOKEN_EXPIRY_SECONDS = 15 * 60;

function getConfig(): JwtConfig {
  const {
    JWT_ACCESS_SECRET: secret,
    JWT_ISSUER: issuer,
    JWT_AUDIENCE: audience,
  } = process.env;

  if (!secret || !issuer || !audience) {
    throw new Error(
      'JWT_ACCESS_SECRET, JWT_ISSUER, and JWT_AUDIENCE must be set in environment',
    );
  }

  return {
    secret,
    issuer,
    audience,
  };
}

export function signAccessToken(
  payload: AccessTokenPayload,
  expiresIn: SignOptions['expiresIn'] = ACCESS_TOKEN_EXPIRY_SECONDS,
): string {
  const { secret, issuer, audience } = getConfig();

  return jwt.sign(
    {
      sub: payload.sub,
      tid: payload.tid,
      sid: payload.sid,
      role: payload.role,
      email: payload.email,
    },
    secret,
    {
      issuer,
      audience,
      algorithm: 'HS256',
      expiresIn,
    },
  );
}

/**
 * Test helper.
 * Use ONLY in unit tests.
 */

export function signTestAccessToken(
  payload: AccessTokenPayload,
  expiresIn: SignOptions['expiresIn'],
): string {
  return signAccessToken(payload, expiresIn);
}

export function verifyAccessToken(
  token: string,
): Required<AccessTokenPayload> & JwtPayload {
  const { secret, issuer, audience } = getConfig();

  try {
    
    const decoded = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      issuer,
      audience,
    }) as Required<AccessTokenPayload> & JwtPayload;

    return decoded;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new TokenExpiredException(err.message);
    }

    if (
      err instanceof jwt.JsonWebTokenError ||
      err instanceof jwt.NotBeforeError
    ) {
      throw new InvalidCredentialsException(err.message);
    }

    throw err;
  }
}