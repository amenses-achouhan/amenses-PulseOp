# PulseOps Phases 4 & 5: Testing & Hardening Plan

## Current State Summary

- **Jest + SWC** is fully configured for API testing (TypeScript via `@swc/jest`)
- **@testing-library/react** is available for frontend component tests
- **One existing test**: `org/apps/api/src/app/app.spec.ts` demonstrates Fastify `server.inject()` pattern
- **No E2E framework** installed (Playwright needs setup)
- **No test database** configuration (per Q5: SQLite for unit tests, Docker Postgres for integration)
- **No CSRF**, **no audit logging**, **no brute-force protection** implemented

---

## Phase 4: Testing — Detailed Task Breakdown

### 4.1 Unit Test AuthService (`auth.service.spec.ts`)

**File**: `org/apps/api/src/app/services/auth.service.spec.ts`

**Strategy**: Mock PrismaClient using `jest-mock-extended` or manual mocks. Test each public method in isolation.

| Test Case | Method | Key Assertions |
|-----------|--------|----------------|
| Creates workspace with owner role and default team | `signupWorkspace()` | Verifies transaction creates org, roles, default team, user, member |
| Rejects duplicate organization slug | `signupWorkspace()` | Throws `AppError('CONFLICT', ...)` |
| Verifies email with valid token | `verifyEmail()` | Updates user status, marks token used |
| Rejects expired verification token | `verifyEmail()` | Throws `AppError('VALIDATION_ERROR', ...)` |
| Login with valid credentials | `login()` | Issues access + refresh cookies, returns user |
| Login with wrong password | `login()` | Throws `AppError('VALIDATION_ERROR', ...)` |
| Login with suspended account | `login()` | Throws `AppError('FORBIDDEN', ...)` |
| Login with unverified email | `login()` | Throws `AppError('VALIDATION_ERROR', ...)` |
| Refresh with valid token | `refresh()` | Issues new cookie pair |
| Refresh with expired token | `refresh()` | Throws `AppError('UNAUTHORIZED', ...)` |
| Logout clears cookies and revokes session | `logout()` | Sets expired cookies, updates session status |
| Creates invitation with temp password | `createInvitation()` | Sends email with Resend |
| Rejects invite from member with insufficient role rank | `createInvitation()` | Throws `AppError('FORBIDDEN', ...)` |
| Completes invitation with correct temp password | `completeInvitation()` | Activates user, issues cookies |
| Resends invitation | `resendInvitation()` | Increments resendCount, sends new email |
| Forgot password sends reset email | `forgotPassword()` | Creates PasswordResetToken, calls emailService |
| Reset password with valid token | `resetPassword()` | Updates password hash, marks token used |
| Change password with correct current password | `changePassword()` | Updates hash, revokes all sessions |
| Change password with wrong current password | `changePassword()` | Throws `AppError('VALIDATION_ERROR', ...)` |

**Dependencies to mock**:
- `this.prisma` — all model methods (`findUnique`, `create`, `update`, `$transaction`)
- `emailService` — `sendVerificationEmail`, `sendInvitationEmail`, `sendPasswordResetEmail`
- `crypto.ts` — `hashPassword`, `verifyPassword`, `hashToken` (or mock at argon2 level)

**Helper setup**:
```typescript
// Mock factory for Prisma
function createMockPrisma(): DeepMockProxy<PrismaClient> {
  return mockDeep<PrismaClient>();
}

// Reusable test fixtures
const mockOrg = { id: 'org-1', name: 'TestOrg', slug: 'testorg' };
const mockUser = { id: 'user-1', email: 'test@test.com', ... };
const mockMember = { id: 'member-1', ... };
```

---

### 4.2 Unit Test AuthGuard (`auth.guard.spec.ts`)

**File**: `org/apps/api/src/app/services/auth.guard.spec.ts`

| Test Case | Function | Key Assertions |
|-----------|----------|----------------|
| Returns 401 if no token in cookies | `authenticate()` | Calls `reply.code(401).send(...)` |
| Returns 401 if token is invalid | `authenticate()` | Catches JWT verify error, sends 401 |
| Sets `request.auth` with valid token + active member | `authenticate()` | Populates userId, organizationId, role, email |
| Returns 401 if member not found or inactive | `authenticate()` | Member query returns null |
| Allows access for matching role | `assertRole()` | Returns true |
| Denies access for insufficient role | `assertRole()` | Sends 403, returns false |
| Returns 401 if no auth on request | `assertRole()` | Sends 401, returns false |
| OWNER can invite any role | `canInviteRole()` | Returns true for all target roles |
| ADMIN can invite below ADMIN | `canInviteRole()` | Returns true for PROJECT_MANAGER, TECH_LEAD, DEVELOPER |
| ADMIN cannot invite OWNER or ADMIN | `canInviteRole()` | Returns false |
| Non-admin cannot invite | `canInviteRole()` | Returns false |

---

### 4.3 Unit Test EmailService (`email.service.spec.ts`)

**File**: `org/apps/api/src/app/services/email.service.spec.ts`

**Strategy**: Mock the `Resend` client. Test that correct emails are constructed and sent.

| Test Case | Method | Key Assertions |
|-----------|--------|----------------|
| Sends verification email with correct params | `sendVerificationEmail()` | Calls `resend.emails.send()` with proper to/subject/html |
| Sends invitation email with temp password | `sendInvitationEmail()` | Includes invite URL and temp password in body |
| Sends password reset email | `sendPasswordResetEmail()` | Includes reset URL with token |
| Handles Resend API error gracefully | `send()` | Returns `{ sent: false, error }` instead of throwing |
| Returns preview in development mode | `send()` | Includes `preview` field in result |

---

### 4.4 Integration Test Auth Routes (`auth.spec.ts`)

**File**: `org/apps/api/src/app/routes/auth.spec.ts`

**Strategy**: Use Fastify `server.inject()` with a fully registered app instance. Use a **test PostgreSQL database** (Docker) or the existing dev database with isolated data (separate schema per test run).

| Test Case | Endpoint | Key Assertions |
|-----------|----------|----------------|
| Full signup flow | `POST /auth/signup-workspace` | Returns 201, creates org + user + member |
| Duplicate signup | `POST /auth/signup-workspace` | Returns 400 with CONFLICT code |
| Verify email with valid token | `POST /auth/verify-email` | Returns 200 |
| Verify email with invalid token | `POST /auth/verify-email` | Returns 400 |
| Login with verified credentials | `POST /auth/login` | Returns 200, sets cookies |
| Login with wrong password | `POST /auth/login` | Returns 401 with VALIDATION_ERROR |
| Refresh valid token | `POST /auth/refresh` | Returns 200, new cookies |
| Refresh without token | `POST /auth/refresh` | Returns 401 |
| Logout clears cookies | `POST /auth/logout` | Returns 200, expired cookies |
| Change password | `POST /auth/change-password` | Returns 200 |
| Change password wrong current | `POST /auth/change-password` | Returns 400 with VALIDATION_ERROR |
| Forgot password | `POST /auth/forgot-password` | Returns 200 |
| Reset password with valid token | `POST /auth/reset-password` | Returns 200 |
| Auth me with valid session | `GET /auth/me` | Returns user auth context |
| Auth me without token | `GET /auth/me` | Returns 401 |

**Test DB Setup**:
```typescript
// Use a separate test database URL
process.env.DATABASE_URL = 'postgresql://.../pulseops_test';
process.env.NODE_ENV = 'test';

// Run migrations before all tests
beforeAll(async () => {
  await execSync('npx prisma migrate deploy');
});

// Clean data between tests
afterEach(async () => {
  await prisma.$transaction([
    prisma.session.deleteMany(),
    prisma.invitation.deleteMany(),
    prisma.organizationMember.deleteMany(),
    prisma.user.deleteMany(),
    prisma.role.deleteMany(),
    prisma.team.deleteMany(),
    prisma.organization.deleteMany(),
  ]);
});
```

---

### 4.5 Integration Test Invitation Routes (`invitations.spec.ts`)

**File**: `org/apps/api/src/app/routes/invitations.spec.ts`

| Test Case | Endpoint | Key Assertions |
|-----------|----------|----------------|
| Accept valid invitation with correct temp password | `POST /auth/complete-invitation` | Redirects to dashboard, sets cookies |
| Accept with wrong temp password | `POST /auth/complete-invitation` | Returns 400 |
| Accept expired invitation | `POST /auth/complete-invitation` | Returns 400 |
| Get invitation details by token | `GET /invitations/:token` | Returns email, org name, expiry |
| Get invalid invitation token | `GET /invitations/:token` | Returns 400 |
| Resend invitation | `POST /organizations/:id/invitations/:invId/resend` | Returns 200, increments resend count |
| Resend without ADMIN role | `POST /organizations/:id/invitations/:invId/resend` | Returns 403 |

---

### 4.6 E2E Tests (Playwright)

**Requirements**: Install `@playwright/test`, create `e2e/` directory.

| Test Case | Flow | Key Checks |
|-----------|------|------------|
| Full user signup + login | Navigate `/signup` → fill form → submit → verify redirect/login flow | Page navigation, form interaction |
| Invitation flow | Signup as owner → navigate `/members` → invite user → logout → accept invite → login | Multi-step user flow |
| Password reset flow | Forgot password → submit → use reset token → login with new password | Token extraction from URL |
| Protected route redirect | Try `/dashboard` without auth → redirected to `/login` | Middleware redirect |
| Login → dashboard access | Login → navigate to `/dashboard` → see user info | Auth context in page |

**Setup**:
```bash
cd org && pnpm add -D @playwright/test --filter @org/web
npx playwright install chromium
```

**Config** (`org/apps/web/playwright.config.ts`):
```typescript
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  webServer: {
    command: 'cd ../api && pnpm start', // or however API is started
    port: 3000,
  },
  use: {
    baseURL: 'http://localhost:3001',
  },
});
```

---

## Phase 5: Hardening — Detailed Task Breakdown

### 5.1 CSRF Protection

**Files**: `org/apps/api/src/app/plugins/security.ts`, `org/apps/web/app/lib/api.ts`

**Decision from Q2**: Full CSRF token exchange (token in cookie + header).

**Implementation**:

1. **Backend**: Add a `GET /auth/csrf-token` endpoint that generates a random token, stores it in an httpOnly cookie (`pulseops_csrf`), and returns the same token in the response body.
2. **Frontend**: On each state-changing request (POST/PUT/DELETE), read the CSRF token from the response cookie (or a meta tag), and include it as a custom header `X-CSRF-Token`.
3. **Validation**: Create a Fastify `preHandler` hook that validates the header matches the cookie on state-changing routes.

```typescript
// Backend approach
app.get('/auth/csrf-token', async (request, reply) => {
  const token = randomToken(16);
  reply.setCookie('pulseops_csrf', token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: cookieSecure,
    path: '/',
  });
  return { csrfToken: token };
});
```

**Decorator/PreHandler**:
```typescript
function csrfProtection(request: FastifyRequest, reply: FastifyReply) {
  const cookieToken = request.cookies?.['pulseops_csrf'];
  const headerToken = request.headers['x-csrf-token'];
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return reply.code(403).send({ error: 'Invalid CSRF token' });
  }
}
```

---

### 5.2 Refresh Token Rotation

**Files**: `org/apps/api/src/app/services/auth.service.ts`

**Current behavior**: Refresh validates and issues new tokens but doesn't invalidate old ones.

**Change**: After successfully validating a refresh token:
1. Revoke the current session (old refresh token)
2. Create a new session with a new refresh token hash
3. Issue new access + refresh cookies

```typescript
// In refresh() method, add:
await this.prisma.session.update({
  where: { id: session.id },
  data: { status: 'REVOKED', revokedAt: new Date() },
});

const newRefreshToken = randomToken();
await this.prisma.session.create({
  data: {
    organizationId: session.organizationId,
    userId: session.userId,
    tokenHash: hashToken(newRefreshToken),
    expiresAt: addSeconds(env.REFRESH_TOKEN_TTL_SECONDS),
    status: 'ACTIVE',
  },
});
```

**Tests**: Verify old refresh token no longer works after refresh; new token works.

---

### 5.3 Audit Logging for Auth Events

**Files**: `org/apps/api/src/app/services/auth.service.ts`

**Implementation**: Create an `AuditService` or simply log to a structured `audit_log` table.

**Prisma model** (add to `schema.prisma`):
```prisma
model AuditLog {
  id             String   @id @default(cuid())
  organizationId String?
  userId         String?
  event          String   // e.g., 'signup', 'login', 'invite_sent', 'password_changed'
  metadata       Json?
  ipAddress      String?
  createdAt      DateTime @default(now())

  @@index([organizationId, createdAt])
  @@index([userId])
}
```

**Events to log**:
| Event | Trigger | Metadata |
|-------|---------|----------|
| `signup` | New workspace created | org slug, email |
| `login` | Successful login | email, role |
| `login_failed` | Failed login attempt | email, reason |
| `invite_sent` | Invitation created | target email, role |
| `invite_accepted` | Invitation completed | email |
| `password_changed` | Change password | user id |
| `password_reset` | Password reset | user id |
| `email_verified` | Email verification | user id |

**Integration**: Call `auditService.log(event, metadata)` at each relevant point in `auth.service.ts`, passing `request.ip` from the route handler.

---

### 5.4 Logout All Sessions

**File**: `org/apps/api/src/app/routes/auth.ts`, `org/apps/api/src/app/services/auth.service.ts`

**New method**:
```typescript
async logoutAllSessions(userId: string, organizationId: string) {
  await this.prisma.session.updateMany({
    where: { userId, organizationId, status: 'ACTIVE' },
    data: { status: 'REVOKED', revokedAt: new Date() },
  });
  return { revoked: true };
}
```

**New route**:
```typescript
app.post(
  '/auth/logout-all',
  { preHandler: [authenticate] },
  async (request, reply) => {
    await authService.logoutAllSessions(request.auth!.userId, request.auth!.organizationId);
    authService.clearAuthCookies(reply);
    return { message: 'All sessions terminated' };
  }
);
```

**Tests**: Verify after calling logout-all, the existing session token can no longer refresh.

---

### 5.5 Brute-Force Protection

**File**: `org/apps/api/src/app/services/auth.service.ts`

**Implementation**: Track failed login attempts per email + IP. After N failures, impose a temporary lockout.

**Approach**: Use an in-memory Map (or Redis) rather than DB for speed.

```typescript
// In-memory store (can be replaced with Redis later)
const loginAttempts = new Map<string, { count: number; lockoutUntil: Date | null }>();

const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION_MINUTES = 15;

function checkBruteForce(email: string, ip: string) {
  const key = `${email}:${ip}`;
  const record = loginAttempts.get(key);

  if (record?.lockoutUntil && record.lockoutUntil > new Date()) {
    throw new AppError('TOO_MANY_REQUESTS', 'Account temporarily locked. Try again later.');
  }

  if (record?.lockoutUntil && record.lockoutUntil <= new Date()) {
    loginAttempts.delete(key);
  }
}

function recordFailedAttempt(email: string, ip: string) {
  const key = `${email}:${ip}`;
  const record = loginAttempts.get(key) ?? { count: 0, lockoutUntil: null };
  record.count += 1;

  if (record.count >= MAX_ATTEMPTS) {
    record.lockoutUntil = addMinutes(LOCKOUT_DURATION_MINUTES);
    record.count = 0;
  }

  loginAttempts.set(key, record);
}

function clearAttempts(email: string, ip: string) {
  loginAttempts.delete(`${email}:${ip}`);
}
```

**Integration**: Call `checkBruteForce()` at the start of `login()`, `recordFailedAttempt()` on failure, `clearAttempts()` on success.

**Note**: For production, replace the in-memory Map with Redis (already available via `@pulseops/redis`).

---

### 5.6 Request Validation Middleware

**Files**: `org/apps/api/src/app/plugins/validation.ts`

**Implementation**: Create a Fastify plugin that hooks into Zod validation errors and returns consistent error responses.

```typescript
import fp from 'fastify-plugin';

export default fp(async function validationPlugin(fastify) {
  fastify.setErrorHandler((error, request, reply) => {
    // Zod validation errors from schema parsing
    if (error instanceof z.ZodError) {
      return reply.code(400).send({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: error.errors.map((e) => ({
          path: e.path.join('.'),
          message: e.message,
        })),
      });
    }

    // Fastify built-in validation errors
    if (error.validation) {
      return reply.code(400).send({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: error.validation,
      });
    }

    // Rate limit errors
    if (error.statusCode === 429) {
      return reply.code(429).send({
        error: 'Too many requests',
        code: 'TOO_MANY_REQUESTS',
      });
    }

    // Default error
    reply.code(error.statusCode ?? 500).send({
      error: error.message ?? 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  });
});
```

**Import in `app.ts`**:
```typescript
await fastify.register(validationPlugin);
```

---

## Dependency Graph

```
Phase 4 (Testing)
  ├── 4.1 AuthService unit tests ─── depends on: Phase 1.2 (AppError)
  ├── 4.2 AuthGuard unit tests ───── depends on: Phase 1.2
  ├── 4.3 EmailService unit tests ── depends on: existing email.service.ts
  ├── 4.4 Auth route integration ─── depends on: Phase 1.1, 1.4, Phase 3 pages
  ├── 4.5 Invitation integration ─── depends on: Phase 1.2, team CRUD
  └── 4.6 E2E tests ─────────────── depends on: Phases 2-3 (frontend pages), Playwright install

Phase 5 (Hardening)
  ├── 5.1 CSRF protection ────────── depends on: token generation + cookie/header validation
  ├── 5.2 Refresh token rotation ─── depends on: session model + auth.service.ts
  ├── 5.3 Audit logging ──────────── depends on: Prisma model + service calls
  ├── 5.4 Logout all sessions ────── depends on: auth.service.ts change
  ├── 5.5 Brute-force protection ─── depends on: login flow in auth.service.ts
  └── 5.6 Validation middleware ──── depends on: Fastify plugin registration
```

---

## Files to Create

| Phase | File | Purpose |
|-------|------|---------|
| 4.1 | `org/apps/api/src/app/services/auth.service.spec.ts` | AuthService unit tests |
| 4.2 | `org/apps/api/src/app/services/auth.guard.spec.ts` | AuthGuard unit tests |
| 4.3 | `org/apps/api/src/app/services/email.service.spec.ts` | EmailService unit tests |
| 4.4 | `org/apps/api/src/app/routes/auth.spec.ts` | Auth route integration tests |
| 4.5 | `org/apps/api/src/app/routes/invitations.spec.ts` | Invitation route integration tests |
| 4.6 | `org/apps/web/e2e/` directory + `playwright.config.ts` | E2E tests |
| 5.1 | Update `security.ts` + add `GET /auth/csrf-token` | CSRF protection |
| 5.2 | Update `auth.service.ts` | Refresh token rotation |
| 5.3 | Prisma migration + `AuditService` | Audit logging |
| 5.4 | Update `auth.service.ts` + `routes/auth.ts` | Logout all sessions |
| 5.5 | Update `auth.service.ts` (login method) | Brute-force protection |
| 5.6 | `org/apps/api/src/app/plugins/validation.ts` | Global validation middleware |

---

## Execution Order

1. **Phase 4.1** (AuthService unit tests) — most critical, covers 18+ test cases
2. **Phase 4.2** (AuthGuard unit tests) — covers 8 test cases
3. **Phase 4.3** (EmailService unit tests) — covers 4 test cases
4. **Phase 4.4** (Auth route integration) — covers 14 test cases, needs test DB
5. **Phase 4.5** (Invitation integration) — covers 6 test cases
6. **Phase 4.6** (E2E tests) — covers 5 test scenarios, needs Playwright
7. **Phase 5.6** (Validation middleware) — foundational, improves all error responses
8. **Phase 5.2** (Refresh token rotation) — security improvement, low risk
9. **Phase 5.4** (Logout all sessions) — new endpoint, isolated change
10. **Phase 5.5** (Brute-force protection) — modifies login flow
11. **Phase 5.3** (Audit logging) — Prisma migration + service integration
12. **Phase 5.1** (CSRF protection) — most complex, touches frontend + backend
