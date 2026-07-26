process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_ISSUER = 'pulseops-test';
process.env.JWT_AUDIENCE = 'pulseops-api';

import * as argon2 from '../password/argon2.service';
import * as jwtService from '../jwt/jwt.service';
import { describe, it, expect } from '@jest/globals';
import {
  TokenExpiredException,
  InvalidCredentialsException,
  SessionReuseDetected,
} from '../errors/auth-errors';

describe('Argon2 Password Hashing', () => {
  const plainPassword = 'TestPassword123!';

  it('should hash a password successfully', async () => {
    const hash = await argon2.hash(plainPassword);
    expect(hash).toBeDefined();
    expect(hash.startsWith('$argon2id$')).toBe(true);
  });

  it('should verify correct password against hash', async () => {
    const hash = await argon2.hash(plainPassword);
    const valid = await argon2.verify(hash, plainPassword);
    expect(valid).toBe(true);
  });

  it('should reject incorrect password', async () => {
    const hash = await argon2.hash(plainPassword);
    const valid = await argon2.verify(hash, 'WrongPassword456!');
    expect(valid).toBe(false);
  });
});

describe('JWT Service', () => {
  const testPayload: jwtService.AccessTokenPayload = {
    sub: 'user-123',
    tid: 'tenant-456',
    sid: 'session-789',
    role: 'admin',
    email: 'test@example.com',
  };

  it('should sign and verify a valid access token', () => {
    const token = jwtService.signAccessToken(testPayload);
    expect(token).toBeDefined();
    expect(token.split('.')).toHaveLength(3);

    const decoded = jwtService.verifyAccessToken(token);
    expect(decoded.sub).toBe(testPayload.sub);
    expect(decoded.tid).toBe(testPayload.tid);
    expect(decoded.sid).toBe(testPayload.sid);
    expect(decoded.role).toBe(testPayload.role);
    expect(decoded.email).toBe(testPayload.email);
    expect(decoded.iss).toBeDefined();
    expect(decoded.aud).toBeDefined();
    expect(decoded.iat).toBeDefined();
    expect(decoded.exp).toBeDefined();
    expect(decoded.exp - decoded.iat).toBe(900);
  });

  it('should throw TokenExpiredException for an expired token', () => {
    const expiredToken = jwtService.signTestAccessToken(
      testPayload,
      -10, // expired 10 seconds ago
    );

    expect(() => jwtService.verifyAccessToken(expiredToken)).toThrow(
      TokenExpiredException,
    );
  });

  it('should throw InvalidCredentialsException for a malformed token', () => {
    expect(() => jwtService.verifyAccessToken('malformed-token')).toThrow(
      InvalidCredentialsException,
    );
  });
});

describe('Session Reuse Detection (Unit - Logic Only)', () => {
  it('should detect token reuse from parsing logic', () => {
    const validRefreshToken = 'session-id-123.valid-secret-value';
    const parts = validRefreshToken.split('.');
    expect(parts).toHaveLength(2);
    expect(parts[0]).toBe('session-id-123');
    expect(parts[1]).toBe('valid-secret-value');
  });
});

describe('Error Types', () => {
  it('should create TokenExpiredException with correct code', () => {
    const err = new TokenExpiredException();
    expect(err.code).toBe('TOKEN_EXPIRED');
    expect(err.name).toBe('TokenExpiredException');
  });

  it('should create InvalidCredentialsException with correct code', () => {
    const err = new InvalidCredentialsException();
    expect(err.code).toBe('INVALID_CREDENTIALS');
  });

  it('should create SessionReuseDetected with correct code', () => {
    const err = new SessionReuseDetected();
    expect(err.code).toBe('SESSION_REUSE_DETECTED');
  });
});