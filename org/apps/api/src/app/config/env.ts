import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  FRONTEND_URL: z.string().url().default('http://localhost:3001'),
  JWT_SECRET: z.string().min(16).default('dev-only-jwt-secret-change-me'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().default(15 * 60),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().default(7 * 24 * 60 * 60),
  INVITATION_TTL_HOURS: z.coerce.number().default(72),
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().default(24),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().default(60),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().default(10),
  AUTH_RATE_LIMIT_WINDOW: z.string().default('1 minute'),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().email().default('PulseOps <onboarding@pulseops.dev>'),
  COOKIE_SECURE: z.coerce.boolean().optional(),
});

export const env = envSchema.parse(process.env);

export const cookieSecure =
  env.COOKIE_SECURE ?? env.NODE_ENV === 'production';

export const authCookieNames = {
  access: 'pulseops_access',
  refresh: 'pulseops_refresh',
};
