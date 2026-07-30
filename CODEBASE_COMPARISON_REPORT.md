# PulseOps Codebase Comparison Report

**Generated:** 2026-07-30  
**Scope:** Current `org/` implementation compared against `PulseOps_Auth_Flow_Analysis.txt`, `README.md`, `report.txt`, and the target plan in `org/Docs/sprint-planning.md`.

## Executive Summary

The current codebase is still in a scaffold / pre-alpha state. The documents are broadly accurate that PulseOps has a working monorepo foundation with API, web, worker, Prisma, Docker, Redis, and PostgreSQL wiring, but almost none of the product MVP exists yet.

The largest gap is between the sprint target and implementation. The sprint plan calls for tenant onboarding, invites, email/password authentication, JWT sessions, RBAC, GitHub OAuth, webhook ingestion, metrics snapshots, dashboard UI, AI summaries, tenant-isolation tests, and staging readiness. The live codebase currently has one Prisma `User` model, public infrastructure endpoints, an Nx welcome frontend, a test BullMQ queue, and mostly placeholder shared libraries.

`PulseOps_Auth_Flow_Analysis.txt` and `report.txt` remain directionally correct. The main drift found during this audit is that `report.txt` says CI/CD is 0% complete, while the repo now has a GitHub Actions workflow. That workflow still needs validation because it uses `npm ci` while the project is documented and configured as a pnpm workspace.

## Comparison Matrix

| Area | Documented / Target State | Current Codebase Evidence | Status | Severity |
|---|---|---|---|---|
| Monorepo foundation | Nx + pnpm workspace with API, web, worker, shared libs | `README.md` documents this structure; `org/package.json` contains Nx/pnpm scripts and dependencies | Mostly present | Low |
| Docker infrastructure | Postgres, Redis, API, worker, web on shared network | `org/infra/docker-compose.yml` defines all five services, health checks, and Docker DNS env vars | Present | Low |
| Prisma data model | Sprint target expects `Tenant`, `User`, `TenantUser`, `Invite`, `Session`, and later MVP tables | `org/prisma/schema.prisma:10` only defines `User` with `id`, `email`, `name`, `createdAt` | Missing | Critical |
| API scaffold | Fastify app with plugin and route autoloading | `org/apps/api/src/app/app.ts:7` autoloads `plugins` and `routes`; `main.ts:8` boots Fastify | Present | Low |
| Auth / JWT | `/auth/login`, `/auth/refresh`, `/auth/logout`, JWT claims, refresh sessions | No auth routes, no JWT plugin registration, no session model; auth packages only appear as dependencies in `org/package.json:93-98` | Missing | Critical |
| Tenant / invite flow | `/tenants`, `/tenants/:id/invites`, `/invites/:token/accept` | No tenant or invite models, routes, services, or pages | Missing | Critical |
| RBAC / tenant isolation | RolesGuard, TenantGuard, decorators, tenant-scoped queries from JWT | No guard/middleware layer; `types/fastify.d.ts` only decorates Prisma; all current routes are public | Missing | Critical |
| GitHub integration | OAuth, encrypted token storage, repo selection, webhook registration | No integration models, OAuth routes, encryption service, GitHub client, or webhook routes | Missing | Critical |
| Webhook ingestion | HMAC verification, durable event rows, BullMQ ingestion worker | Only test queue route and test queue worker exist; no GitHub payload processing | Missing | High |
| Metrics / dashboard | `/metrics`, `metrics_snapshot`, dashboard charts/cards/filters | No metrics schema/API; `apps/web/app/page.tsx` is 469 lines of Nx welcome content | Missing | High |
| AI summaries | Worker-based PR summaries and weekly digest | No AI provider interface, summary models, queues, routes, or UI | Missing | High |
| Web application shell | Auth provider, dashboard, login/signup/invite pages | `org/apps/web/app/layout.tsx:3` still uses generated metadata; no providers or app routes | Missing | High |
| Testing | Unit, integration, tenant isolation, E2E, contract tests | API test expects stale `{ message: "Hello API" }` at `org/apps/api/src/app/app.spec.ts:18`; no auth/integration tests | Mostly missing | High |
| CI/CD | Sprint plan wants lint/typecheck/test/build on PRs | `org/.github/workflows/ci.yml` exists, but uses Node 24 and `npm ci` despite pnpm workspace docs | Partial / risky | Medium |

## Codebase Findings

### Backend API

The Fastify skeleton exists and is cleanly separated into `main.ts`, plugin autoloading, and route autoloading. `org/apps/api/src/main.ts:8-12` creates the Fastify server, registers the app plugin, and listens on `HOST` / `PORT`. `org/apps/api/src/app/app.ts:8-16` autoloads `plugins` and `routes`.

Only infrastructure routes are implemented:

- `GET /health` checks PostgreSQL with `SELECT 1` and returns `ok` or `error` in `org/apps/api/src/app/routes/health.ts:11-18`.
- `GET /` returns API name/status/database state in `org/apps/api/src/app/routes/root.ts:6-16`.
- `GET /queue/test` publicly enqueues a test BullMQ job in `org/apps/api/src/app/routes/test.ts:4-13`.

There is no request authentication, no CORS/helmet/rate-limit registration, no JWT plugin setup, no protected route convention, and no business service implementation. `user.service.ts` is fully commented out.

### Data Model and Data Access

The Prisma schema is the main blocker for every product feature. `org/prisma/schema.prisma:10-15` contains only:

```prisma
model User {
  id        String   @id @default(cuid())
  email     String   @unique
  name      String?
  createdAt DateTime @default(now())
}
```

This does not support passwords, verification, sessions, tenants, memberships, invites, GitHub integrations, repositories, webhook events, metrics, summaries, audit logs, or tenant isolation.

There is also repository drift. `org/libs/data-access/repositories/user.repository.ts:3-15` contains a functional `findAll` / `create` repository, while the public barrel exports the stub repository from `org/libs/data-access/src/index.ts:1-3`. That stub throws `Not Implemented` for `findById`, `findByEmail`, and `create` in `org/libs/data-access/src/repositories/user.repository.ts:7-19`.

### Frontend

The web app is still generated Nx starter UI, not a PulseOps product surface. `org/apps/web/app/layout.tsx:3-6` has generated metadata (`Welcome to web`, `Generated by create-nx-workspace`), and `org/apps/web/app/page.tsx` is a 469-line welcome page.

Missing frontend pieces include:

- login page
- signup / tenant creation page
- invite acceptance page
- authenticated dashboard
- GitHub integration settings
- metrics and summaries views
- `AuthProvider`
- TanStack Query provider despite `@tanstack/react-query` being installed

### Worker and Queues

BullMQ is present but only as a test queue. `org/libs/queues/src/lib/test.queue.ts:4-6` creates `test-queue`, and both `org/libs/queues/src/lib/worker.ts:4-12` and `org/apps/worker/src/main.ts:34-42` create workers for that same queue. The app worker also logs `process.env.REDIS_URL` at `org/apps/worker/src/main.ts:29`, which should be removed before real secret-bearing config is added.

There are no dedicated workers for webhook ingestion, metrics aggregation, AI summary generation, invite cleanup, or scheduled weekly digest generation.

### Infrastructure and Configuration

Docker Compose mostly matches the README. `org/infra/docker-compose.yml:1-113` defines Postgres, Redis, API, worker, web, volumes, health checks, and a shared network.

Environment configuration is too thin for the sprint target. `org/.env.example:1-5` contains only `DATABASE_URL`, `HOST`, `PORT`, `REDIS_URL`, and `NODE_ENV`. There are no values for `JWT_SECRET`, refresh-token secrets, password pepper, SMTP/email provider, GitHub OAuth credentials, webhook secret, encryption key, AI provider key, or frontend API URL.

### Tests and CI

The API test appears stale. The implemented root route returns `{ name, status, database }` in `org/apps/api/src/app/routes/root.ts:12-16`, but `org/apps/api/src/app/app.spec.ts:18` expects `{ message: "Hello API" }`. That test will likely fail or require DB mocking/availability depending on how the route is exercised.

CI exists at `org/.github/workflows/ci.yml`, which is a drift from `report.txt` claiming CI/CD is 0% complete. However, the workflow uses `actions/setup-node` with `cache: 'npm'` and runs `npm ci` at `org/.github/workflows/ci.yml:28-37`, while the project is documented as pnpm-based and has a pnpm lockfile. This likely needs conversion to pnpm before CI can be trusted.

## Document Drift Notes

### `PulseOps_Auth_Flow_Analysis.txt`

This file is still highly accurate for the auth/invite scope. Its key claims are confirmed:

- The schema has only a minimal `User`.
- Auth, invite, tenant, session, role, and password fields/models are absent.
- Auth-related packages are installed but not wired.
- The frontend has no auth/dashboard flows.
- Tests for auth/invite/tenant isolation do not exist.

Minor drift: it mentions a circular self-import in `libs/queues/src/lib/worker.ts`, but the current file imports `workerConnection` relatively from `./redis.js`. That specific issue appears fixed or changed. The broader queue implementation is still only a test scaffold.

### `README.md`

The README accurately describes the scaffolded monorepo, Docker services, basic API endpoints, and current ports. It overstates some library readiness:

- `@pulseops/config` is described as Zod-validated config, but the implementation is still a stub.
- `@pulseops/logger` is described as Pino structured logging, but the logger lib is effectively scaffold-level.
- Repository status says environment config is Zod-validated, which is not reflected in live app wiring.

### `report.txt`

`report.txt` is broadly accurate on product incompleteness: auth, business logic, GitHub integration, dashboard, AI, and tenant isolation are not implemented.

The main stale claim is CI/CD. The live repo now has `org/.github/workflows/ci.yml`, so CI is not 0% from a file-presence perspective. It remains unproven and likely misconfigured for pnpm.

### `org/Docs/sprint-planning.md`

The sprint planning document is a target plan, not a reflection of current state. Most epics from E2 onward are not implemented. The current codebase roughly corresponds to a partial E1 foundation with Docker, Nx, Prisma, Fastify, Next.js, and BullMQ scaffolded.

## Highest-Risk Gaps

1. **No tenant boundary exists.** Without `Tenant` / membership models and tenant-scoped repositories, none of the multi-tenant safety requirements can be enforced.
2. **No auth layer exists.** Public endpoints, missing JWT registration, missing session storage, and missing password hashing block every protected workflow.
3. **Public test queue endpoint.** `GET /queue/test` is publicly accessible and should be removed, protected, or limited to development.
4. **Data-access exports are inconsistent.** Consumers importing the public barrel receive a throwing stub, while a separate repository path contains a partial implementation.
5. **CI may not run correctly.** The workflow uses npm commands in a pnpm workspace.
6. **Frontend is not product UI.** There is no login, signup, invite, dashboard, or provider setup.
7. **No tenant-isolation tests.** The most critical SaaS security requirement has no automated coverage.

## Recommended Next Implementation Order

1. **Stabilize foundation**
   - Convert CI to pnpm and verify lint/test/build/typecheck commands.
   - Fix or remove the stale API root test.
   - Remove or protect the public test queue route.
   - Resolve the duplicate/stub `UserRepository` export.

2. **Add tenant/auth schema**
   - Add `Tenant`, `User`, `TenantUser`, `Invite`, and `Session`.
   - Add password hash, verification/login timestamps, role enum, invite status enum, refresh-token hash fields, and required indexes.
   - Add required env vars for JWT, refresh tokens, SMTP/email, and encryption.

3. **Implement auth and invite backend**
   - Register security plugins (`helmet`, `cors`, rate limit, JWT).
   - Implement signup/tenant creation transaction.
   - Implement login, refresh, logout, invite create, invite accept.
   - Ensure tenant id and role always come from verified auth context.

4. **Add RBAC and isolation tests**
   - Implement Fastify auth decorators/hooks or middleware equivalents.
   - Add role checks for admin-only invite operations.
   - Add integration tests for two-tenant isolation before building GitHub/metrics features.

5. **Build frontend onboarding**
   - Replace Nx welcome page with login/signup/invite/dashboard shell.
   - Add auth state provider and API client handling access-token/session behavior.

6. **Proceed to GitHub, ingestion, metrics, and AI**
   - Implement GitHub OAuth and encrypted token storage.
   - Add webhook receipt with HMAC verification and durable event persistence.
   - Add ingestion workers, `metrics_snapshot`, dashboard API/UI, and AI summary workers after tenant/auth is proven.

## Verification Performed

This report was generated from non-destructive inspection only. Existing source documents were not modified.

Commands used included:

- `rg --files`
- `rg -n "auth|login|invite|tenant|JWT|RBAC|github|webhook|dashboard|metrics|argon|bcrypt|session|role" ...`
- `nl -ba` on key Prisma, API, web, worker, Docker, env, CI, and package files
- `git status --short`

Pre-existing worktree state before creating this file showed:

```text
 M org/libs/queues/src/lib/worker.ts
?? PulseOps_Auth_Flow_Analysis.txt
?? report.txt
```

Those files were not changed by this report task.
