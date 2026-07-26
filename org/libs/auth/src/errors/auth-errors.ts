/**
 * Base application error for the auth domain.
 * Carries a machine-readable `code` for upper-tier mapping to HTTP status codes.
 */
export class AuthError extends Error {
  public readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Thrown when an access token has expired.
 * Upper tiers should map this to HTTP 401.
 */
export class TokenExpiredException extends AuthError {
  constructor(message = 'Access token has expired') {
    super(message, 'TOKEN_EXPIRED');
  }
}

/**
 * Thrown when a token has an invalid signature or is malformed.
 * Upper tiers should map this to HTTP 401.
 */
export class InvalidCredentialsException extends AuthError {
  constructor(message = 'Token is invalid or malformed') {
    super(message, 'INVALID_CREDENTIALS');
  }
}

/**
 * Thrown when a refresh token is replayed (reuse detected).
 * This triggers immediate revocation of all sessions for the user.
 * Upper tiers should map this to HTTP 401 with a special flag
 * indicating all sessions must be cleared client-side.
 */
export class SessionReuseDetected extends AuthError {
  constructor(message = 'Refresh token reuse detected — all sessions revoked') {
    super(message, 'SESSION_REUSE_DETECTED');
  }
}