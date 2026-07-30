# PulseOps Phase 4: Testing Plan

## Executive Summary

After deep analysis of the current codebase, **4 of 6 test areas already have substantial coverage**:

| Item | Status | Existing Coverage | Remaining Work |
|------|--------|------------------|----------------|
| 4.1 AuthService unit tests | 95% done | 1061 lines, 11 methods, 40+ test cases | ~6 missing cases |
| 4.2 AuthGuard unit tests | 90% done | 269 lines, 3 functions, 21 test cases | ~2 missing cases |
| 4.3 EmailService unit tests | 90% done | 245 lines, 3 methods, 12 test cases | ~1 missing case |
| 4.4 Auth routes integration | 65% done | 605 lines, 9 route handlers, 14 test cases | Expand w/ more scenarios |
| 4.5 Invitation/Team routes | 0% done | No spec files exist | Full creation needed |
| 4.6 E2E tests | 0% done | Playwright installed, no config/test files | Full creation needed |

**Estimated total new test code**: ~1,200-1,500 lines across all 6 items.

---

## 4.1 Unit Tests — AuthService (`auth.service.spec.ts`)

### Assessment: Already comprehensive (1061 lines)

The existing spec covers all 11 public methods extensively, using:
- `jest.mock('../config/env', ...)` for env configuration
- `jest.mock('../utils/crypto', ...)` for deterministic crypto
- `jest.mock('../email.service', ...)` to prevent real email sending
- `createMockPrisma()` helper returning an object with 11 model-tables (all jest.fn)
- Manual mock setup (not `jest-mock-extended`)

### Missing Test Cases to Add

| # | Test Case | Method | Prerequisites |
|---|-----------|--------|---------------|
| 1 | `login()` with `mustChangePassword: true` | `login()` | Add `mustChangePassword: true` to mockUser, assert `PASSWORD_CHANGE_REQUIRED` |
| 2 | `refresh()` with `mustChangePassword: true` | `refresh()` | Same — assert `PASSWORD_CHANGE_REQUIRED` thrown |
| 3 | `createInvitation()` with non-existent `teamId` | `createInvitation()` | Mock `team.findUnique` → null, assert `NOT_FOUND` |
| 4 | `signupWorkspace()` — Re-throw on `$transaction` unexpected error | `signupWorkspace()` | Mock `$transaction` to throw generic Error, assert propagation |
| 5 | `login()` — duplicate `$transaction` call verification | `login()` | Verify `$transaction` called exactly once (ensures atomic) |
| 6 | `refresh()` — valid session but user is `DEACTIVATED` | `refresh()` | Set user `isActive: false`, assert `UNAUTHORIZED` |

### Mocking Strategy

**Keep existing pattern**: `createMockPrisma()` manual mock. No need for `jest-mock-extended`. The current approach provides full type flexibility (though the mocks are typed loosely as `Record<string, any>`).

### Fixtures Already Available (reusable)

- `OWNER_ROLE`, `ADMIN_ROLE`, `PM_ROLE`, `TL_ROLE`, `DEV_ROLE`
- `mockOrganization`, `mockUser`, `mockMember`
- `mockApp`, `mockReply` with typed `setCookie`/`clearCookie` spies
- All tokens (verification, invitation, password reset)

### Decisions Needed

- [ ] **None** — implementation is straightforward add-ons to existing file.

---

## 4.2 Unit Tests — AuthGuard (`auth.guard.spec.ts`)

### Assessment: Already strong (269 lines)

Covers `authenticate()` (5 tests), `assertRole()` (4 tests), `canInviteRole()` (12 tests covering all inviter/target role combinations). Role hierarchy validated thoroughly.

### Missing Test Cases to Add

| # | Test Case | Function | Prerequisites |
|---|-----------|----------|---------------|
| 1 | `authenticate()` with **expired** JWT token | `authenticate()` | Call `app.jwt.sign()` with `{ expiresIn: '0s' }`, assert 401 |
| 2 | `assertRole()` with user having **lower** role than minimum | `assertRole()` | Set request.auth.role to DEVELOPER, allowed=['OWNER','ADMIN'], assert 403 |

### Mocking Strategy

**Keep existing**: `createMocks()` helper returns `{ app, request, reply, prisma }`. The test builds a real Fastify instance (via the mock) with JWT plugin registered, then signs real tokens using the test secret.

### Decisions Needed

- [ ] **None** — straightforward additions to existing file.

---

## 4.3 Unit Tests — EmailService (`email.service.spec.ts`)

### Assessment: Already solid (245 lines)

Covers all 3 public methods in both modes (no API key → dev preview, with API key → Resend call). Tests name fallback to "there". Tests error propagation from Resend.

### Missing Test Cases to Add

| # | Test Case | Method | Prerequisites |
|---|-----------|--------|---------------|
| 1 | Resend API **graceful failure** (caught error) | `send()` | Mock `resend.emails.send` to throw, assert returns `{ delivered: false, reason: error.message }` |

### Mocking Strategy

**Keep existing**: `jest.mock('resend', ...)` creates mock `Resend` constructor. `beforeEach` resets the mock email `send` implementation.

### Decisions Needed

- [ ] **None** — single test addition.

---

## 4.4 Integration Tests — Auth Routes (`auth.spec.ts`)

### Assessment: Partially complete (605 lines)

Uses Fastify `server.inject()` pattern (Supertest-equivalent for Fastify) with mock-Prisma. Covers signup, verify-email, login, refresh, logout, forgot-password, reset-password, change-password, GET /auth/me.

### Framework/Tooling

**Keep existing**:
- `Fastify.inject()` (no Supertest needed — Fastify has built-in HTTP injection)
- Mock-Prisma via `createMockPrisma()` + `jest.mock` for env/email/crypto
- JWT signing with test secret

### Test Database Strategy

**Recommendation: Stay with mock-Prisma for these integration tests.**
- A real test DB (Docker Postgres) adds complexity without proportional value for auth route tests
- The `app.inject()` + mock-Prisma pattern is fast and reliable
- Reserve real-DB testing for E2E (4.6)

If the team later wants real-DB integration tests, create a separate `test-setup.ts` that:
1. Starts a Postgres via Docker (or uses Testcontainers)
2. Runs Prisma migrations before all tests
3. Seeds minimal data per test suite
4. Tears down after

### Test Cases to Add

| # | Test Case | Route | Key Assertions |
|---|-----------|-------|----------------|
| 1 | Login with `mustChangePassword: true` | `POST /auth/login` | Status 403, code `PASSWORD_CHANGE_REQUIRED` |
| 2 | Refresh with `mustChangePassword: true` | `POST /auth/refresh` | Status 401, code `PASSWORD_CHANGE_REQUIRED` |
| 3 | Complete signup→verify→login→refresh→logout flow | All auth routes | Sequence: 201→200→200 with cookies→200 with new cookies→200 |
| 4 | Login with email not yet verified | `POST /auth/login` | Status 403, code `VALIDATION_ERROR` for email |
| 5 | Refresh with expired session token | `POST /auth/refresh` | Return 401 |
| 6 | POST /auth/me with valid access token | `GET /auth/me` | Return 200 with user object |
| 7 | POST /auth/me with expired access token | `GET /auth/me` | Return 401 |
| 8 | Tenant isolation: Org A user cannot access Org B data | Various | Via JWT manipulation |

### Fixtures/Setup Needed

- **Cookie injection helper**: Parse `set-cookie` headers from login response and re-attach to subsequent requests (already partially done in existing spec with `header.split(';')` pattern at line 182-187)
- **Flow-level test helper**: `async function runAuthFlow()` that signs up, verifies, and logs in one user for use by downstream tests
- **Token factory**: Helper to generate expired JWT tokens for expiry tests

### Decisions Needed

- [ ] **Skip real test DB for integration tests** — use mock-Prisma (recommended)
- [ ] **OR Add Docker Postgres test DB** and a `test-setup.ts` that runs migrations before each suite
- [ ] Should flow tests (test case 3) be in a separate `auth-flow.spec.ts` or appended to `auth.spec.ts`?

---

## 4.5 Integration Tests — Invitation/Team Routes (NEW)

### Assessment: 0% coverage — 4 files need new spec files

| File | Lines | Dependencies | Complexity |
|------|-------|--------------|------------|
| `team.service.ts` | 91 | PrismaClient, AppError | Low (4 methods) |
| `teams.ts` (route) | 97 | TeamService, auth.guard, Zod | Medium (4 endpoints) |
| `organizations.ts` (route) | 122 | AuthService, auth.guard, Zod | Medium (3 endpoints + 3-tier visibility) |
| `invitations.ts` (route) | 22 | AuthService, Zod | Low (1 endpoint) |

### Framework/Tooling

- **Service tests**: Same `createMockPrisma()` + Jest as auth.service.spec.ts
- **Route tests**: Same Fastify `app.inject()` + mock-Prisma as auth.spec.ts

### Test Database Strategy

**Recommendation**: Same as 4.4 — use mock-Prisma. The route handlers are thin wrappers around service calls + Zod validation + auth guards. Mock-Prisma covers the business logic and error paths effectively.

### Specific Test Cases

#### `team.service.spec.ts` (new file)

| # | Test Case | Method | Key Assertions |
|---|-----------|--------|----------------|
| 1 | Creates team with valid name | `createTeam()` | Returns team object with correct orgId |
| 2 | Rejects team name < 2 chars | `createTeam()` | Throws `VALIDATION_ERROR` |
| 3 | Rejects duplicate team name | `createTeam()` | Throws `CONFLICT` |
| 4 | Lists teams with member count | `listTeams()` | Returns array with `_count.members` |
| 5 | Returns empty array when no teams | `listTeams()` | Returns `[]` |
| 6 | Gets team by id | `getTeam()` | Returns team with `_count.members` |
| 7 | Throws NOT_FOUND for non-existent team | `getTeam()` | Throws `NOT_FOUND` |
| 8 | Throws NOT_FOUND for cross-org access | `getTeam()` | Team exists but orgId doesn't match, throws `NOT_FOUND` |
| 9 | Deletes team with no members | `deleteTeam()` | Returns `{ deleted: true }` |
| 10 | Rejects deleting Default team | `deleteTeam()` | Throws `VALIDATION_ERROR` |
| 11 | Rejects deleting team with members | `deleteTeam()` | Throws `CONFLICT` |
| 12 | Throws NOT_FOUND for deleting non-existent team | `deleteTeam()` | Throws `NOT_FOUND` |

#### `teams.spec.ts` (new route file)

| # | Test Case | Endpoint | Key Assertions |
|---|-----------|----------|----------------|
| 1 | POST /teams creates team when auth + role allows | POST /teams | Status 200 with team |
| 2 | POST /teams returns 401 unauthenticated | POST /teams | Status 401 |
| 3 | POST /teams returns 403 for DEVELOPER role | POST /teams | Status 403 |
| 4 | POST /teams returns 400 for invalid body | POST /teams | Status 400, VALIDATION_ERROR |
| 5 | GET /teams lists teams | GET /teams | Status 200, returns array |
| 6 | GET /teams returns 401 unauthenticated | GET /teams | Status 401 |
| 7 | GET /teams/:id returns team | GET /teams/:id | Status 200 with team |
| 8 | GET /teams/:id returns 404 for missing | GET /teams/:id | Status 404 |
| 9 | DELETE /teams/:id deletes team | DELETE /teams/:id | Status 200 |
| 10 | DELETE /teams/:id returns 403 for DEVELOPER | DELETE /teams/:id | Status 403 |
| 11 | DELETE /teams/:id rejects Default team | DELETE /teams/:id | Status 400 |

#### `organizations.spec.ts` (new route file)

| # | Test Case | Endpoint | Key Assertions |
|---|-----------|----------|----------------|
| 1 | GET /organizations/:id/members returns members for OWNER | GET /organizations/:id/members | 200, full visibility: all fields present |
| 2 | GET /organizations/:id/members returns limited fields for DEVELOPER | GET /organizations/:id/members | 200, email/phone/name nulled for non-Owner members |
| 3 | GET /organizations/:id/members returns 403 for cross-org access | GET /organizations/:id/members | 403 |
| 4 | GET /organizations/:id/members returns 401 unauthenticated | GET /organizations/:id/members | 401 |
| 5 | POST /organizations/:id/invitations creates invitation | POST /organizations/:id/invitations | 200, returns invitationId |
| 6 | POST /organizations/:id/invitations rejects DEVELOPER inviter | POST /organizations/:id/invitations | 403 |
| 7 | POST /organizations/:id/invitations rejects invalid role target | POST /organizations/:id/invitations | 403 |
| 8 | POST /organizations/:id/invitations returns 400 for invalid body | POST /organizations/:id/invitations | 400 |
| 9 | POST /organizations/:id/invitations/:invitationId/resend resends | POST resend | 200 |
| 10 | POST resend returns 403 for DEVELOPER | POST resend | 403 |

#### `invitations.spec.ts` (new route file)

| # | Test Case | Endpoint | Key Assertions |
|---|-----------|----------|----------------|
| 1 | GET /invitations/:token returns invitation for valid token | GET /invitations/:token | 200, returns inviteOrg, inviterName |
| 2 | GET /invitations/:token returns 400 for invalid/expired token | GET /invitations/:token | 400 |

### Mocking Strategy

For route tests, replicate the pattern from `auth.spec.ts`:
1. Hoisted `var mockPrisma` and `var mockEmailService`
2. `jest.mock` for env, email.service, crypto
3. `buildTestApp()` that registers Fastify, JWT, Cookie plugins, then registers the route
4. For authenticated routes, manually set the access token cookie before injection

### Fixtures/Setup Needed

- **Shared `buildTestApp` helper**: The existing auth.spec.ts has `buildTestApp()` with auth routes registered. Extract a reusable `buildTestApp()` that can register any route module. Consider a helper like:
  ```ts
  // test-utils.ts
  async function buildTestApp(routePlugin: (app: FastifyInstance) => Promise<void>) {
    const server = Fastify();
    await server.register(jwt, { secret: 'test-secret' });
    await server.register(cookie);
    server.decorate('prisma', mockPrisma);
    await server.register(routePlugin);
    return server;
  }
  ```
- **Authenticated request helper**: `async function injectAuth(app, options, memberOverride?)` that adds a valid JWT cookie to any inject call
- **Role matrix**: Array of `{ role: RoleName, allowed: boolean }` pairs for permission testing

### Decisions Needed

- [ ] Should shared test utilities be extracted to `org/apps/api/src/app/test-utils.ts` or kept inline per spec?
- [ ] Should `team.service.spec.ts` test team CRUD logic in isolation, or is route-level testing via `app.inject()` sufficient?

---

## 4.6 E2E Tests — Playwright (NEW)

### Assessment: 0% coverage

`@playwright/test` is already installed at workspace root (`org/package.json`). Nx plugin is configured (`@nx/playwright/plugin` with `targetName: "e2e"`). But no Playwright config file or test files exist.

### Framework/Tooling

**Tool**: Playwright via `@nx/playwright/plugin`
**Running**: `npx nx e2e api-e2e` (convention) or direct `npx playwright test`
**Config**: Needs `playwright.config.ts` at project root or under `org/apps/api/e2e/`

### Test Database Strategy

**Recommendation: Real Docker Postgres for E2E only.**
- E2E tests need a real backend to exercise full request/response cycle
- Create `org/apps/api/e2e/docker-compose.e2e.yml` (or add a `test` service to existing docker-compose.yml)
- Use a separate DB (e.g., `pulseops_e2e`) that gets dropped/recreated before each test run
- Alternatively, use the existing `postgres` service with a separate database name

Setup flow:
1. `docker compose -f infra/docker-compose.yml up -d postgres` (start Postgres if not running)
2. `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/pulseops_e2e npx prisma migrate deploy`
3. `npx playwright test`
4. (Optional tear down)

### Test Scenarios

| # | Scenario | Steps | Assertions |
|---|----------|-------|------------|
| 1 | Successful signup and email verification | Navigate to /signup, fill form, submit → navigate to /verify-email with token | Success message shown, redirect to /login or /dashboard |
| 2 | Login flow | Navigate to /login, enter credentials, submit | Redirect to /dashboard, see user name/email |
| 3 | Invitation flow | Login as admin → navigate to /members → invite user → open invitation link → accept | Invitation form shows, acceptance succeeds |
| 4 | Password reset flow | Navigate to /forgot-password → enter email → navigate to /reset-password with token | Reset form shows, new password accepted |
| 5 | Unauthenticated route protection | Try to access /dashboard without cookie | Redirect to /login |
| 6 | Sign-out | Login → click sign-out | Redirect to /, auth cookie cleared |

### Test Data Strategy

- **Seeded via API**: Use `apiRequest`-like helpers to create test data before E2E tests
- **Or Prisma seed**: Create a `e2e/seed.ts` that populates test data
- **Tokens**: Have a helper that generates valid tokens (verification, invitation, password reset) directly in the DB for known test users

### Playwright Config Structure

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  webServer: [
    {
      command: 'npx nx serve api',
      port: 3000,
      reuseExistingServer: true,
    },
    {
      command: 'npx nx serve web',
      port: 3001,
      reuseExistingServer: true,
    },
  ],
  use: {
    baseURL: 'http://localhost:3001',
  },
});
```

### Fixtures/Setup Needed

- `e2e/helpers.ts` — Functions to create test org/user/tokens directly via Prisma
- `e2e/fixtures.ts` — Test user credentials, org slugs
- `e2e/global-setup.ts` — Run migrations, seed data before all tests

### Decisions Needed

- [ ] Where to place E2E tests — `org/apps/api/e2e/` (recommended), `org/e2e/`, or `org/apps/web/e2e/`?
- [ ] Should E2E tests start the API + Web servers automatically (Playwright `webServer` config) or rely on them already running?
- [ ] Database teardown strategy — drop/recreate before each run, or before each test suite?
- [ ] Should we use real email sending (Resend) for E2E or mock the email service at the E2E level?

---

## Coverage Gaps in Current Implementation (flagged by this analysis)

The testing process will expose these issues in the current code:

| # | Issue | Location | Severity | Description |
|---|-------|----------|----------|-------------|
| 1 | Duplicate slug returns raw Prisma P2002 | `auth.service.ts:signupWorkspace` — `$transaction` block | Medium | Route `errorResponse` would map to 500 INTERNAL_ERROR, not CONFLICT. Should catch P2002 and translate to AppError('CONFLICT'). |
| 2 | Default team name hardcoded as `'Default'` | `team.service.ts:73` | Low | Should reference a constant from `env.ts` or `auth.service.ts` for DRYness |
| 3 | Invitations route returns 400 for all errors | `invitations.ts:18` | Low | No 404 for not-found vs 400 for validation errors |
| 4 | Login `organization.status` check is generic | `auth.service.ts:login` | Low | Checks `!== 'ACTIVE'` which catches PENDING + DEACTIVATED together; no specific DEACTIVATED messaging |
| 5 | Refresh PASSWORD_CHANGE_REQUIRED → 401 | `auth.ts:141` | Low | Login would return 403 for same error; refresh returns 401. Inconsistent but arguably acceptable (401 hides info). |
| 6 | Email graceful failure has no retry mechanism | `email.service.ts` + `auth.service.ts` | Low | Non-delivered emails are only logged via `console.warn`; no retry or dead-letter queue |

**Recommendation**: Fix #1 (P2002 → AppError('CONFLICT')) as part of 4.1 test implementation since the test for duplicate slug will need to expect the correct behavior. The others can be addressed in a separate hardening pass (Phase 5) or left as non-blocking.

---

## Shared Fixtures / Setup Needed

### Across 4.1-4.5 (Unit + Integration)

**Already reusable** from `auth.service.spec.ts`:
- Role definitions: `OWNER_ROLE`, `ADMIN_ROLE`, `PM_ROLE`, `TL_ROLE`, `DEV_ROLE` (with `rank` values 5,4,3,2,1)
- `mockOrganization`: `{ id, name, slug, status: 'ACTIVE', createdAt, updatedAt }`
- `mockUser`: `{ id, name, email, phone, passwordHash, isActive, mustChangePassword, createdAt }`
- `mockMember`: `{ id, organizationId, userId, roleId, teamId, isActive, joinedAt }`

**Needs extraction to shared file**:
- `createMockPrisma()` — Currently duplicated in `auth.service.spec.ts` and `auth.spec.ts`. Extract to `org/apps/api/src/app/test-utils.ts` (or similar)
- `buildTestApp()` — Currently only in `auth.spec.ts`. Generalize for registering any route plugin.

### For 4.6 (E2E)

- `e2e/helpers.ts` — Prisma client factory, token generators, DB seed/cleanup
- `e2e/global-setup.ts` — Pre-test database setup
- `.env.e2e` — E2E-specific environment variables (API URL, Web URL, test credentials)

---

## Cross-Cutting Decisions

| # | Decision | Options | Recommendation |
|---|----------|---------|----------------|
| 1 | Real test DB vs mock-Prisma for 4.4/4.5 | (a) mock-Prisma like existing auth.spec.ts, (b) Docker Postgres + migrations | **(a) mock-Prisma** — faster, consistent with existing patterns, sufficient for route-level integration tests |
| 2 | Shared test utilities file? | (a) `org/apps/api/src/app/test-utils.ts`, (b) Inline per spec | **(a) Shared file** — `createMockPrisma()` and role fixtures already duplicated |
| 3 | Playwright config location | (a) `org/apps/api/e2e/`, (b) `org/e2e/`, (c) `org/apps/web/e2e/` | **(a) `org/apps/api/e2e/`** — keeps it with the backend project that runs it |
| 4 | E2E local dev vs CI server for webServer | (a) Playwright `webServer` auto-start, (b) Manual start | **(a) Auto-start** — `webServer` config with `reuseExistingServer: true` |
| 5 | E2E test data seeding | (a) Via API calls, (b) Direct Prisma inserts, (c) Seed script | **(b) Direct Prisma inserts** — fastest for setup, use a helper `createTestUser()` |
| 6 | Coverage reporting | (a) Jest built-in, (b) NYC/istanbul, (c) Skip for now | **(c) Skip for now** — focus on functional coverage first |

---

## Recommended Sequence

```
Step 1: 4.1 — Add 6 missing test cases to auth.service.spec.ts
Step 2: 4.2 — Add 2 missing test cases to auth.guard.spec.ts
Step 3: 4.3 — Add 1 missing test case to email.service.spec.ts
Step 4: 4.4 — Extend auth.spec.ts with 8 new test cases
Step 5: 4.5a — Create team.service.spec.ts (12 test cases)
Step 6: 4.5b — Create teams.spec.ts (11 test cases)
Step 7: 4.5c — Create organizations.spec.ts (10 test cases)
Step 8: 4.5d — Create invitations.spec.ts (2 test cases)
Step 9: 4.6 — Create E2E Playwright config + 6 test scenarios
```

**Dependencies**:
- 4.5 must follow 4.1 (AuthService methods are used in invitations/organizations routes)
- 4.6 must be last (E2E depends on the entire backend + frontend being stable)
- Steps 1-4 and Steps 5-8 could be parallelized between two developers

---

## Implementation per Item

For each implementation item, the code mode will need to:
1. Create/modify `.spec.ts` files following existing patterns
2. Add new test cases using the described assertions
3. Run `npx nx test api` to verify all tests pass
4. For E2E (4.6): Run `npx nx e2e api-e2e` to verify
5. Update `plan.md` with any uncovered edge cases found during implementation
