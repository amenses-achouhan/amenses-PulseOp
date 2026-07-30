// Set required env vars before any module is loaded.
// This prevents ZodError from env.ts and @fastify/cookie from failing.
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test?schema=public';
process.env.COOKIE_SECRET = 'test-cookie-secret-at-least-16-chars!!';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-16-chars!!';
process.env.FRONTEND_URL = 'http://localhost:3001';
