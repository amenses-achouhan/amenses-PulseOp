export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/**
 * Standard error codes used across the API.
 * - PASSWORD_CHANGE_REQUIRED: User must change their password before proceeding (returns 403)
 */
export const ErrorCodes = {
  PASSWORD_CHANGE_REQUIRED: 'PASSWORD_CHANGE_REQUIRED',
} as const;

export function errorResponse(error: unknown) {
  if (error instanceof AppError) {
    return { error: error.message, code: error.code };
  }
  if (error instanceof Error) {
    return { error: error.message, code: 'INTERNAL_ERROR' };
  }
  return { error: 'Request failed', code: 'INTERNAL_ERROR' };
}
