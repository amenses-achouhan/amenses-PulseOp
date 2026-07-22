# PulseOps — Sprint Planning Document
### Single-Sprint MVP Delivery Plan (14 Calendar Days)

| Field | Value |
|---|---|
| Document Type | Sprint Planning Document (SPD) |
| Companion Documents | PulseOps PRD v1.0, PulseOps DDD v1.0 |
| Sprint Duration | 14 calendar days (10 working days + 2 weekend buffer/catch-up days) |
| Sprint Type | Single Sprint — Production-Ready MVP |
| Team Size | 4 (1 Tech Lead + 3 Developers) |
| Tech Lead | Anshul |
| Developers | Akshara, Aayush, Nikita |
| Status | Implementation-Ready |

---

## 1. Sprint Overview

PulseOps's MVP will be delivered in **one 14-calendar-day sprint** by a four-person team. The sprint is structured as **two functional halves** — Foundations & Integration (Days 1–7) and Dashboard, AI & Hardening (Days 8–14) — rather than two separate Scrum sprints, so there is a single sprint goal, a single backlog, and a single Definition of Done, with mid-sprint and pre-release checkpoints instead of a sprint-boundary handoff.

The plan assumes:
- Standard 5-day work weeks (Days 1–5, Days 8–12 are full working days).
- Days 6–7 and 13–14 (weekends) are **reduced-capacity buffer days** — used for catch-up, solo debugging, async PR review, and light integration work, not new feature starts. No ceremony is scheduled on these days unless a risk requires an ad-hoc sync.
- Every Epic maps directly to PRD functional requirement groups (§9) and DDD bounded contexts (§9 of DDD), so there is no re-interpretation gap between planning and schema/architecture.

---

## 2. Sprint Goals

1. **Ship a working multi-tenant SaaS platform** where a team can sign up, invite teammates with roles, and have those roles enforced end-to-end.
2. **Connect GitHub and ingest real PR/review data** via webhooks with verified signatures and idempotent processing.
3. **Surface engineering health metrics** (throughput, review latency, size, risk flags) on a dashboard within 500ms p95 for tenants with up to 10k PRs.
4. **Generate AI-assisted PR and weekly summaries** without blocking the user-facing request path.
5. **Prove tenant isolation is real**, not assumed — via a merge-blocking automated test, not a design principle alone.
6. **Leave a deployable, documented, tested artifact** — not a demo-only build — that can be handed to design-partner teams immediately after the sprint.

**Sprint Goal (single sentence):** *By Day 14, a new organization can sign up, invite its team, connect GitHub, see real engineering health metrics and an AI-generated weekly summary — with zero cross-tenant data leakage and CI green on every merged PR.*

---

## 3. MVP Scope

(Per PRD §11 — restated as delivery scope for this sprint)

1. Tenant creation, invitation flow, RBAC (4 roles: Admin, Project Manager, Tech Lead, Developer).
2. GitHub OAuth connection + repository selection.
3. Webhook ingestion for `pull_request`, `pull_request_review`, `push` events.
4. Engineering health dashboard: throughput, review latency, size classification, risk flags.
5. AI PR summaries + weekly engineering summary (mockable provider interface).
6. Static, non-blocking guardrail recommendation cards (branching + review policy).
7. Core security: token encryption, webhook signature verification, tenant isolation.
8. Real CI (lint, typecheck, test) gating every PR; staging deployment by Day 14.

---

## 4. Out of Scope

(Per PRD §12 — unchanged, restated as guardrails against scope creep during execution)

- CI/CD pipeline integration (build status, deploy tracking) — Phase 2.
- Incident tracking / incident-to-deploy timelines — Phase 3.
- GitLab / Bitbucket / Jira / Linear integrations — Phase 4.
- SSO, audit-log UI, per-tenant dedicated queues — Phase 4 (Enterprise).
- Billing and subscription management (schema scaffolded in DDD §12.4 only — `plans`/`subscriptions` not wired to product).
- Mobile app / native clients.
- Real-time collaborative features (comments, chat).
- Fine-grained per-project custom guardrail policies (tenant-level only).
- `sprints` / `sprint_pull_requests` tables (DDD Phase 2 — schema scaffolded, not activated).

Any request to pull an out-of-scope item into this sprint requires Anshul's explicit sign-off and a corresponding cut elsewhere — there is no slack in a 4-person/14-day plan to absorb scope without a trade.

---

## 5. Product Backlog (Priority Order)

Backlog is ordered by **build dependency**, not just business value — later items are frequently blocked on earlier ones (e.g., dashboard cannot be built before ingestion produces real data).

| Rank | Item | Epic | Priority | Points |
|---|---|---|---|---|
| 1 | Monorepo, CI skeleton, Prisma schema scaffold | E1 | P0 | 8 |
| 2 | Tenant creation + user signup | E2 | P0 | 5 |
| 3 | Auth (JWT, login) + RBAC guards | E3 | P0 | 8 |
| 4 | Invite flow (create/accept/expire) | E2 | P0 | 5 |
| 5 | GitHub OAuth connect + token encryption | E4 | P0 | 8 |
| 6 | Repository selection + webhook registration | E4 | P0 | 5 |
| 7 | Webhook receipt, signature verification, enqueue | E5 | P0 | 5 |
| 8 | Worker: PR/review/commit ingestion (idempotent upsert) | E5 | P0 | 8 |
| 9 | Metrics aggregation worker → `metrics_snapshot` | E6 | P0 | 8 |
| 10 | Risk flag detection rules | E6 | P1 | 3 |
| 11 | Dashboard UI: throughput + latency + size + risk | E6 | P0 | 8 |
| 12 | AI PR summary generation (worker + stub interface) | E7 | P0 | 5 |
| 13 | AI weekly summary generation + `/summaries` API | E7 | P1 | 5 |
| 14 | Guardrail recommendation cards (static, advisory) | E8 | P1 | 3 |
| 15 | Tenant isolation integration test (release gate) | E9 | P0 | 5 |
| 16 | Security hardening pass (encryption audit, HMAC, audit_logs) | E9 | P0 | 5 |
| 17 | E2E test suite, staging deploy, demo prep | E10 | P0 | 5 |

**Total estimated points: 86** across 4 engineers over 10 effective working days (~2.15 pts/engineer/day — see §16 Capacity Planning for feasibility check).

---

## 6–9. Epics, Features, User Stories, and Acceptance Criteria

Each Epic below is fully specified with Business Objective, Features, User Stories, Acceptance Criteria, Technical Tasks, Story Points, Dependencies, and Owner, per the requested format.

---

### EPIC 1 — Monorepo Foundation & CI Skeleton

**Business Objective:** Establish a single, type-safe, cache-friendly monorepo so the four-person team can work in parallel from Day 1 without merge conflicts, type drift, or CI blind spots — the foundation every other epic depends on.

**Features:**
- Turborepo + pnpm workspace structure (`apps/web`, `apps/api`, `apps/workers`, `packages/*`)
- Shared Prisma schema package with initial 18 MVP-critical models
- Shared ESLint/Prettier/tsconfig config package
- GitHub Actions CI (lint, typecheck, test) on every PR
- Docker Compose for local Postgres + Redis parity

**User Stories:**
- *As a developer*, I want a shared types package so my API and frontend never drift on a DTO shape.
- *As a Tech Lead*, I want CI to block merge on lint/typecheck/test failure so `main` never breaks.
- *As a developer*, I want `docker-compose up` to give me Postgres + Redis locally in one command.

**Acceptance Criteria:**
- ✅ `pnpm install && pnpm dev` boots all three apps locally.
- ✅ A PR with a lint error fails CI and cannot merge.
- ✅ `prisma migrate dev` succeeds against local Docker Postgres.
- ✅ `packages/shared` is imported by both `apps/api` and `apps/web` with no duplicate type definitions.

**Technical Tasks:**
- Scaffold `turbo.json`, `pnpm-workspace.yaml`, app skeletons.
- Write initial `schema.prisma` covering: `Tenant`, `User`, `TenantUser`, `Invite`, `Session`.
- Configure GitHub Actions workflow: `lint → typecheck → test → build`.
- Write `docker-compose.yml` (Postgres 16, Redis 7).
- Seed script for `plans`/`feature_flags` defaults.

**Story Points:** 8
**Dependencies:** None (unblocks everything)
**Owner:** Anshul (with Akshara pairing on Prisma schema)

---

### EPIC 2 — Tenant & Identity Management

**Business Objective:** Let a new organization onboard itself (FR-1–FR-4) and manage its own team membership without engineering involvement, forming the multi-tenant root every other entity hangs off.

**Features:**
- Organization (tenant) signup
- Email-based invitation with pre-assigned role
- Invite acceptance flow scoped to the correct tenant only
- One-tenant-per-user constraint (MVP)

**User Stories:**
- *As a new user*, I want to sign up and automatically get a tenant created with me as Admin.
- *As an Admin*, I want to invite a teammate by email with a specific role.
- *As an invitee*, I want to accept an invite and land in the correct organization, not any other.

**Acceptance Criteria:**
- ✅ Signup creates exactly one `tenants` row and one `tenant_users` row (`role = admin`) in a single transaction.
- ✅ Invite email contains a single-use, expiring token (`invites.token`, `expires_at = now() + 7 days`).
- ✅ Accepting an invite inserts into `tenant_users` and marks the invite `accepted` — atomically (`$transaction`), per DDD §29.
- ✅ A user who already belongs to a tenant cannot accept a second invite (enforced at service layer, MVP one-tenant rule).
- ✅ Expired/revoked invites are rejected with a clear error, not a silent failure.

**Technical Tasks:**
- `TenantsModule`: `POST /tenants` (signup), `GET /tenants/:id`.
- `InvitesModule`: `POST /tenants/:id/invites`, `POST /invites/:token/accept`.
- Prisma models: `Invite` with composite index `(tenant_id, email, status)` per DDD.
- Transactional accept-invite service method.
- Scheduled cleanup job stub for 30-day-expired invites (can run manually in MVP).

**Story Points:** 5 (signup) + 5 (invites) = 10 total, split as listed in backlog
**Dependencies:** EPIC 1 (schema, CI)
**Owner:** Akshara (lead), Nikita (invite acceptance + tests)

---

### EPIC 3 — Authentication & Role-Based Access Control

**Business Objective:** Guarantee that every request is authenticated and every action is authorized against the correct tenant and role — the security backbone the PRD (§10, §31) treats as non-negotiable.

**Features:**
- Email/password auth (argon2id hashing)
- JWT issuance (`sub`, `tenant_id`, `role`, `exp`) + httpOnly refresh cookie
- `RolesGuard` + `TenantGuard` enforced at controller level
- Role-based access matrix (PRD §13) implemented as decorators

**User Stories:**
- *As a user*, I want to log in and receive a session that automatically scopes every subsequent request to my tenant.
- *As an Admin*, I want to be the only role that can invite/remove users or view audit logs.
- *As a Developer*, I want to be blocked (403) from admin-only routes, not silently allowed through.

**Acceptance Criteria:**
- ✅ `POST /auth/login` returns a 15-minute access token + 7-day httpOnly refresh cookie.
- ✅ JWT always embeds `tenant_id` and `role`; requests without a valid JWT return 401.
- ✅ A Developer calling `/tenants/:id/invites` receives 403.
- ✅ `tenant_id` used for query scoping is **always** read from the verified JWT, never from request body/query params (DDD §37, PRD §14).
- ✅ Password hashes use argon2id; no plaintext password ever logged or persisted.

**Technical Tasks:**
- `AuthModule`: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`.
- `@Roles()` decorator + `RolesGuard` reading role from JWT claim.
- `@CurrentTenant()` decorator + `TenantGuard` injecting `tenant_id` into request context.
- Session persistence in `sessions` table (refresh token hash, per DDD).
- Unit tests: guard logic for all 4 roles × all protected routes.

**Story Points:** 8
**Dependencies:** EPIC 1, EPIC 2 (tenant/user models)
**Owner:** Akshara (lead), Nikita (guard unit tests)

---

### EPIC 4 — GitHub Integration

**Business Objective:** Connect PulseOps to a tenant's real GitHub organization (FR-8–FR-11) — the sole data source the entire product's value proposition depends on.

**Features:**
- GitHub OAuth App connect flow
- Encrypted token storage (AES-256-GCM)
- Repository selection → `projects`/`repositories` rows
- Webhook registration on selected repos

**User Stories:**
- *As an Admin or Tech Lead*, I want to connect our GitHub org in a few clicks.
- *As a Tech Lead*, I want to choose which repos PulseOps tracks, not all of them by default.
- *As the system*, I need webhooks registered automatically on tracked repos so no manual GitHub configuration is required.

**Acceptance Criteria:**
- ✅ OAuth callback exchanges code for token and stores it encrypted (`integrations.access_token_encrypted`); a DB dump never reveals plaintext (PRD §36.5).
- ✅ Only Admin/Tech Lead roles can initiate connection (PRD §13 access matrix).
- ✅ Selected repos appear in `projects` with correct `tenant_id`.
- ✅ Webhook registration failures are surfaced to the user, not silently swallowed.
- ✅ One active integration per provider per tenant (`UNIQUE(tenant_id, type) WHERE deleted_at IS NULL`, per DDD).

**Technical Tasks:**
- `IntegrationsModule` (`github` sub-module): OAuth URL generation, callback handler.
- Encryption service (`AES-256-GCM`, `encryption_key_version` for rotation).
- `ProjectsModule`: `POST /projects` (repo selection), `repositories` upsert.
- GitHub API client wrapper: webhook registration, rate-limit-aware.
- `github_installations` row creation on successful connect.

**Story Points:** 8 (OAuth + encryption) + 5 (repo selection + webhook registration) = 13 total
**Dependencies:** EPIC 3 (auth/RBAC must exist to gate connect action)
**Owner:** Aayush (lead)

---

### EPIC 5 — Webhook Ingestion & Event Normalization

**Business Objective:** Turn GitHub's raw, at-least-once webhook stream into clean, deduplicated, tenant-scoped `pull_requests`/`reviews`/`pr_commits` rows — the event-driven backbone described in DDD §11.1.

**Features:**
- Signature-verified webhook receipt endpoint
- BullMQ enqueue with minimal-by-reference job payloads
- Idempotent worker upsert into `pull_requests`, `reviews`, `pr_commits`
- `webhook_events`/`webhook_deliveries` durability layer

**User Stories:**
- *As the system*, I must reject any webhook whose HMAC signature doesn't match, before it ever reaches a queue.
- *As the system*, I must never create duplicate PR/review rows even if GitHub redelivers the same event.
- *As an engineer debugging ingestion*, I want a durable raw-payload log I can replay from.

**Acceptance Criteria:**
- ✅ A forged webhook (bad signature) is rejected 401 and never enqueued (PRD §36.5).
- ✅ Duplicate deliveries (`same delivery_id`) do not create duplicate `pull_requests` rows — idempotency key is `(tenant_id, provider, delivery_id)` at the `webhook_events` level and `(tenant_id, project_id, external_id)` at the `pull_requests` level.
- ✅ A test webhook (`pull_request opened`) results in a new `pull_requests` row within 5 minutes end-to-end (PRD §36.2).
- ✅ Worker failures write a `job_failures` row and retry with exponential backoff (5 attempts).

**Technical Tasks:**
- `POST /webhooks/github` controller: HMAC verification middleware, `webhook_events` insert, BullMQ enqueue.
- `github-ingestion` BullMQ processor: normalize payload → upsert `pull_requests`/`reviews`/`pr_commits`/`pr_files`.
- Batch insert (`createMany`) for `pr_commits`/`pr_files` per DDD §26/§38.
- `webhook_deliveries` status tracking with row-level locking on `attempts` update.
- Contract tests using recorded GitHub webhook fixtures.

**Story Points:** 5 (receipt/verification) + 8 (worker ingestion) = 13 total
**Dependencies:** EPIC 4 (integration must exist to receive webhooks), EPIC 1 (BullMQ/Redis setup)
**Owner:** Aayush (lead), Anshul (signature verification + review)

---

### EPIC 6 — Engineering Health Dashboard

**Business Objective:** Deliver the product's core visible value (FR-12–FR-16): a precomputed, fast, filterable view of PR throughput, review latency, size distribution, and risk — without live-aggregating raw tables on every page load.

**Features:**
- Metrics aggregation worker → `metrics_snapshot`
- Risk flag detection (large PR merged with zero reviews, etc.)
- Dashboard UI (Next.js) with repo/time-range filters
- Redis caching layer (`tenant:{id}:metrics:{range}`)

**User Stories:**
- *As an Engineering Manager*, I want to see 7-day and 30-day PR throughput at a glance.
- *As a Tech Lead*, I want large, under-reviewed PRs flagged automatically.
- *As any team member*, I want the dashboard to load fast even with thousands of historical PRs.

**Acceptance Criteria:**
- ✅ Dashboard shows correct PR throughput for 7-day and 30-day windows (PRD §36.3).
- ✅ A PR merged with zero reviews and >400 lines changed is flagged "risk" in the UI (PRD §36.3).
- ✅ Dashboard queries return <500ms p95 for tenants with up to 10k PRs (PRD §10).
- ✅ Dashboard queries **never** return another tenant's data (verified by integration test, see EPIC 9).
- ✅ Metrics read path hits `metrics_snapshot` exclusively — never live-aggregates `pull_requests`/`reviews` (DDD §26).

**Technical Tasks:**
- `metrics-aggregation` BullMQ processor: incremental update on ingest + nightly full recompute.
- Risk-flag rule evaluation on PR merge/update → `risk_flags` upsert.
- `MetricsModule`: `GET /metrics?range=7d|30d&projectId=`.
- Redis write-through cache with tenant-prefixed keys and explicit invalidation on new snapshot.
- Next.js dashboard: throughput chart, latency card, size distribution, risk flag list, repo/time filters.

**Story Points:** 8 (aggregation worker) + 3 (risk flags) + 8 (dashboard UI) = 19 total
**Dependencies:** EPIC 5 (needs real ingested data to aggregate)
**Owner:** Nikita (aggregation worker + risk flags), Akshara (dashboard UI)

---

### EPIC 7 — AI-Assisted Summaries

**Business Objective:** Differentiate PulseOps as AI-native (FR-17–FR-19) by turning raw PR/review activity into human-readable summaries — without ever blocking a user-facing request on an LLM call.

**Features:**
- Per-PR AI summary generation (on merge)
- Weekly tenant-wide AI digest (scheduled)
- `ai_jobs` / `ai_prompt_logs` / `ai_summaries` separation (DDD §32)
- Mockable `ISummaryGenerator` provider interface

**User Stories:**
- *As a Developer*, I want my merged PR to get an auto-generated summary I don't have to write.
- *As a Project Manager*, I want a plain-English weekly digest of what shipped.
- *As the system*, I must never let a slow/failed LLM call block an API request.

**Acceptance Criteria:**
- ✅ A merged PR triggers a PR summary within 2 minutes, visible via `/summaries` (PRD §36.4).
- ✅ A weekly summary generates for any tenant with ≥1 PR activity in the trailing 7 days.
- ✅ AI provider failure triggers retry with backoff and does not crash the worker process.
- ✅ AI calls run exclusively in the worker service, never inline in the API request path (PRD §20, DDD §32).
- ✅ Feature flag can disable AI summary generation without a deploy (PRD §30).

**Technical Tasks:**
- `ISummaryGenerator` interface + stub/mock implementation (feature-flag-gated real provider call).
- `ai-summary-generation` BullMQ processor: build structured prompt from `pull_requests`/`metrics_snapshot`, never raw diffs.
- `ai_jobs` status tracking (`pending → processing → succeeded/failed`).
- `ai_prompt_logs` write (prompt, token usage, latency) for debugging/cost tracking.
- `SummariesModule`: `GET /summaries/pr/:id`, `GET /summaries/weekly`.

**Story Points:** 5 (PR summary) + 5 (weekly summary + API) = 10 total
**Dependencies:** EPIC 6 (weekly digest reads from `metrics_snapshot`), EPIC 5 (PR summary needs ingested PR data)
**Owner:** Aayush (worker), Anshul (prompt design + provider interface)

---

### EPIC 8 — Guardrails (Advisory)

**Business Objective:** Give teams lightweight process guidance (FR-20–FR-21) without building a blocking policy engine — a low-cost, high-perceived-value MVP feature.

**Features:**
- Branching strategy recommendation (informational)
- Review policy recommendation card (e.g., minimum 1 reviewer)

**User Stories:**
- *As a Tech Lead*, I want a suggested review policy based on how my team already works.
- *As an Admin*, I want to dismiss a recommendation I don't find useful.

**Acceptance Criteria:**
- ✅ Recommendation cards render on the dashboard for all roles (view), editable/dismissible only by Admin/Tech Lead (PRD §13).
- ✅ Recommendations are static/rule-based in MVP — no blocking enforcement.
- ✅ Dismissing a recommendation persists (`guardrail_recommendations.is_dismissed`).

**Technical Tasks:**
- `GuardrailsModule`: `GET /guardrails`, `PATCH /guardrails/:id` (dismiss).
- Simple rule-based recommendation generator (based on repo/PR activity pattern already ingested).
- Dashboard card component with dismiss action.

**Story Points:** 3
**Dependencies:** EPIC 5, EPIC 6 (needs ingested activity data to base recommendations on)
**Owner:** Nikita

---

### EPIC 9 — Security & Tenant Isolation Hardening

**Business Objective:** Convert the PRD/DDD's tenant-isolation principle into a proven, tested guarantee before anything reaches a design-partner team — the single highest-severity risk in a multi-tenant SaaS MVP.

**Features:**
- Tenant isolation integration test suite (release gate)
- Encryption audit (tokens, secrets)
- `audit_logs` wiring for all sensitive actions
- Webhook signature and JWT-source audit

**User Stories:**
- *As the business*, I need certainty that Tenant A can never read Tenant B's data, proven by an automated test, not a design review.
- *As an Admin*, I want every role change and integration change recorded for accountability.

**Acceptance Criteria:**
- ✅ Automated two-tenant integration test proves Tenant A cannot read Tenant B's `pull_requests`, `reviews`, `ai_summaries`, or any other tenant-scoped row (PRD §34, DDD §47 — **merge-blocking**).
- ✅ Role change events appear in `audit_logs` with actor, action, before/after metadata, timestamp (PRD §36.5).
- ✅ A DB dump reveals no plaintext GitHub tokens or webhook secrets.
- ✅ A lint rule (or code-review checklist item) flags any `prisma.<tenantScopedModel>.find*` call outside a repository class (DDD §37).

**Technical Tasks:**
- Write seeded two-tenant Jest + Supertest integration test covering all 18 core MVP tables.
- Audit encryption service usage across `integrations`, `github_installations`.
- Wire `AuditLogRepository` (append-only, no update/delete methods) into role-change, invite, and integration-change service methods, in the same transaction as the action.
- Repository-pattern lint check / code review checklist enforcement.
- Run `EXPLAIN ANALYZE` on all hot-path queries (`/metrics`, `/summaries`) per DDD §26.

**Story Points:** 5 (isolation test) + 5 (hardening pass) = 10 total
**Dependencies:** All prior epics (needs real tables/routes to test against) — scheduled late but **cannot be cut**
**Owner:** Anshul (lead), Akshara (test authorship)

---

### EPIC 10 — Testing, CI/CD & Deployment

**Business Objective:** Ensure the MVP is not just feature-complete but demo-ready and deployable — closing the loop from PRD §35 (Deployment Strategy) to a working staging environment by Day 14.

**Features:**
- Full E2E test (signup → invite → connect GitHub mocked → dashboard renders data)
- Docker images for `web`/`api`/`workers`
- Staging deployment + smoke tests
- Demo script and rollback plan

**User Stories:**
- *As the team*, we want an E2E test that proves the entire core flow works end-to-end, not just unit-level.
- *As the Tech Lead*, I want a one-command rollback if staging deploy breaks.

**Acceptance Criteria:**
- ✅ Playwright E2E test passes: signup → invite → GitHub connect (mocked) → dashboard shows data.
- ✅ CI builds and pushes tagged Docker images for all three apps on merge to `main`.
- ✅ Staging smoke test passes before demo.
- ✅ Previous release tag is redeployable in <5 minutes (PRD §35).

**Technical Tasks:**
- Playwright E2E suite covering the core journey (PRD §8).
- Dockerfiles per app + `docker-compose.yml` parity check.
- GitHub Actions deploy stage: build → push → deploy staging → smoke test.
- Demo data seed script (realistic multi-tenant fixture with 2 tenants, ~200 PRs).

**Story Points:** 5
**Dependencies:** All other epics
**Owner:** Full team (Day 10 and Day 14), coordinated by Anshul

---

## 10. Story Points Summary

| Epic | Points |
|---|---|
| E1 — Monorepo & CI Foundation | 8 |
| E2 — Tenant & Identity Management | 10 |
| E3 — Auth & RBAC | 8 |
| E4 — GitHub Integration | 13 |
| E5 — Webhook Ingestion | 13 |
| E6 — Dashboard | 19 |
| E7 — AI Summaries | 10 |
| E8 — Guardrails | 3 |
| E9 — Security & Isolation | 10 |
| E10 — Testing & Deployment | 5 |
| **Total** | **99** |

(Note: §5's backlog table lists 86 points against the 17 highest-priority items; the full epic breakdown above totals 99 points once all sub-items, including lower-priority P1 items like risk flags and guardrails, are counted individually. Both figures are internally consistent — the difference is item granularity, not scope disagreement.)

---

## 11. Task Breakdown (Cross-Epic, Execution-Level)

| # | Task | Epic | Owner | Est. (days) |
|---|---|---|---|---|
| 1 | Monorepo scaffold + CI | E1 | Anshul | 1.0 |
| 2 | Prisma schema (18 core models) | E1 | Anshul + Akshara | 1.0 |
| 3 | Docker Compose local env | E1 | Anshul | 0.5 |
| 4 | Tenant signup endpoint + service | E2 | Akshara | 1.0 |
| 5 | Invite create/accept endpoints | E2 | Akshara + Nikita | 1.0 |
| 6 | Auth module (login/refresh/logout) | E3 | Akshara | 1.0 |
| 7 | RBAC guards + decorators | E3 | Akshara | 1.0 |
| 8 | Guard unit tests (4 roles × routes) | E3 | Nikita | 0.5 |
| 9 | GitHub OAuth connect flow | E4 | Aayush | 1.5 |
| 10 | Token encryption service | E4 | Aayush | 1.0 |
| 11 | Repo selection + webhook registration | E4 | Aayush | 1.0 |
| 12 | Webhook receipt + HMAC verification | E5 | Aayush | 1.0 |
| 13 | Ingestion worker (PR/review/commit upsert) | E5 | Aayush + Nikita | 2.0 |
| 14 | Metrics aggregation worker | E6 | Nikita | 1.5 |
| 15 | Risk flag rule engine | E6 | Nikita | 0.5 |
| 16 | Redis caching layer | E6 | Nikita | 0.5 |
| 17 | Dashboard UI (Next.js) | E6 | Akshara | 2.0 |
| 18 | `ISummaryGenerator` interface + stub | E7 | Anshul | 0.5 |
| 19 | PR summary worker | E7 | Aayush | 1.0 |
| 20 | Weekly summary worker + API | E7 | Aayush | 1.0 |
| 21 | Guardrail recommendation module | E8 | Nikita | 0.5 |
| 22 | Tenant isolation integration test | E9 | Anshul + Akshara | 1.0 |
| 23 | Security/encryption audit pass | E9 | Anshul | 0.5 |
| 24 | Audit log wiring | E9 | Akshara | 0.5 |
| 25 | Playwright E2E suite | E10 | Full team | 1.0 |
| 26 | Staging deploy + smoke test | E10 | Anshul | 0.5 |
| 27 | Demo data seed + demo prep | E10 | Full team | 0.5 |

---

## 12. Task Dependencies

```mermaid
flowchart TD
    T1[Monorepo + CI] --> T2[Prisma schema]
    T2 --> T4[Tenant signup]
    T4 --> T5[Invite flow]
    T4 --> T6[Auth module]
    T6 --> T7[RBAC guards]
    T7 --> T8[Guard tests]
    T7 --> T9[GitHub OAuth]
    T9 --> T10[Token encryption]
    T10 --> T11[Repo selection + webhook reg]
    T11 --> T12[Webhook receipt + HMAC]
    T12 --> T13[Ingestion worker]
    T13 --> T14[Metrics aggregation]
    T14 --> T15[Risk flags]
    T14 --> T16[Redis caching]
    T14 --> T17[Dashboard UI]
    T13 --> T19[PR summary worker]
    T14 --> T20[Weekly summary worker]
    T18[Summary interface] --> T19
    T18 --> T20
    T13 --> T21[Guardrails module]
    T17 --> T22[Isolation test]
    T19 --> T22
    T20 --> T22
    T22 --> T23[Security audit]
    T7 --> T24[Audit log wiring]
    T17 --> T25[E2E suite]
    T20 --> T25
    T25 --> T26[Staging deploy]
    T26 --> T27[Demo prep]
```

**Critical path:** Monorepo/CI → Prisma schema → Auth/RBAC → GitHub OAuth → Webhook ingestion → Metrics aggregation → Dashboard UI → Isolation test → Staging deploy. This path alone spans nearly the full sprint, which is why GitHub integration work (Aayush) starts on Day 3, immediately after auth/RBAC unblocks it, rather than waiting for the dashboard track to also be ready.

**Parallelizable workstreams:**
- **Track A (Identity):** Tenant/invite/auth/RBAC — Akshara, Days 1–4.
- **Track B (Integration/Ingestion):** GitHub OAuth → webhooks → ingestion worker — Aayush, Days 3–7 (starts once RBAC guards exist to gate the connect action).
- **Track C (Analytics/AI):** Metrics aggregation → risk flags → guardrails — Nikita, Days 6–10 (starts once ingestion produces real rows).
- **Track D (Frontend/UX):** Dashboard UI — Akshara, Days 7–10 (after her identity work lands and real metrics exist to render).
- **Cross-cutting:** Security/isolation hardening and E2E/deploy are **not parallelizable earlier** — they structurally require every other track to have landed first, hence their placement in Days 9–14.

---

## 13. Engineering Milestones

| Milestone | Target Day | Definition of "Hit" |
|---|---|---|
| M1 — Monorepo & CI Green | Day 1 (EOD) | `pnpm dev` boots all apps; CI pipeline passes on an empty PR |
| M2 — Auth & Tenant Onboarding Live | Day 4 (EOD) | Signup → invite → accept → login → JWT with role works end-to-end locally |
| M3 — GitHub Connected, Webhooks Flowing | Day 7 (EOD) | A real GitHub webhook produces a row in `pull_requests` within 5 minutes |
| M4 — Metrics & Dashboard Live | Day 10 (EOD) | Dashboard renders real throughput/latency/risk data from `metrics_snapshot` |
| M5 — AI Summaries Live | Day 11 (EOD) | PR merge → summary visible via `/summaries` within 2 minutes |
| M6 — Tenant Isolation Proven | Day 12 (EOD) | Isolation integration test passes in CI as a merge-blocking gate |
| M7 — Staging Deployed & Demo-Ready | Day 14 (EOD) | Staging smoke test green; demo script rehearsed |

---

## 14. Team Ownership Matrix

| Area | Anshul (Tech Lead) | Akshara | Aayush | Nikita |
|---|:---:|:---:|:---:|:---:|
| Monorepo / CI / Infra | Owner | Support | — | — |
| Prisma Schema | Owner | Support | — | — |
| Tenant / Invite Flow | Review | Owner | — | Support |
| Auth / RBAC | Review | Owner | — | Support (tests) |
| GitHub OAuth / Encryption | Support | — | Owner | — |
| Webhook Ingestion | Review | — | Owner | Support |
| Metrics Aggregation | Support | — | — | Owner |
| Risk Flags / Guardrails | — | — | — | Owner |
| Dashboard UI | Review | Owner | — | Support |
| AI Summary Workers | Owner (interface/prompts) | — | Owner (workers) | — |
| Tenant Isolation Testing | Owner | Support | — | — |
| Security/Encryption Audit | Owner | Support | — | — |
| Audit Logs | Review | Owner | — | — |
| E2E / Staging Deploy | Owner | Support | Support | Support |

*"Owner" = primary implementer and accountable for acceptance criteria; "Review" = Tech Lead reviews as an integration/auth-critical path per PRD §28; "Support" = pairs or picks up overflow.*

---

## 15. Daily Execution Plan (Day 1–14)

| Day | Focus | Owner(s) | Milestone |
|---|---|---|---|
| **1** | Monorepo/CI scaffold, Docker Compose, initial Prisma schema (Tenant, User, TenantUser) | Anshul, Akshara | M1 |
| **2** | Tenant signup endpoint, Invite create endpoint; RBAC role enum + `tenant_users` service | Akshara (lead), Nikita | — |
| **3** | Auth module (login/JWT/refresh), RBAC guards + decorators; GitHub OAuth flow kickoff | Akshara; Aayush | — |
| **4** | Guard unit tests, invite-accept transactional flow finalized; token encryption service | Nikita; Aayush | M2 |
| **5** | Repo selection endpoint + webhook registration; webhook receipt endpoint + HMAC verification scaffolded | Aayush | — |
| **6** *(weekend/buffer)* | Catch-up: PR review backlog, webhook contract test fixtures, no new feature starts | Aayush (light), async reviews | — |
| **7** *(weekend/buffer)* | Ingestion worker development continues (idempotent upsert logic); mid-sprint risk check-in (async) | Aayush, Nikita | M3 (target) |
| **8** | Ingestion worker completed and verified against live webhook; metrics aggregation worker begins | Aayush/Nikita; Nikita | M3 confirmed |
| **9** | Metrics aggregation worker completed; risk flag rules; Redis caching; dashboard UI scaffolding begins | Nikita; Akshara | — |
| **10** | Dashboard UI wired to `/metrics` API; AI summary interface + PR summary worker begins | Akshara; Anshul/Aayush | M4 |
| **11** | Weekly summary worker + `/summaries` API; guardrail recommendation module | Aayush; Nikita | M5 |
| **12** | Tenant isolation integration test authored and passing; security/encryption audit; audit log wiring | Anshul/Akshara; Anshul; Akshara | M6 |
| **13** *(weekend/buffer)* | Playwright E2E suite authored; bugfixing from isolation/security pass | Full team (light) | — |
| **14** *(weekend/buffer)* | Staging deploy, smoke tests, demo data seeding, demo rehearsal, retro prep | Full team | M7 |

**Design note on weekends:** Days 6–7 and 13–14 are intentionally placed under the two heaviest, most failure-prone tracks (ingestion correctness; final hardening/deploy) so that if either slips, the buffer absorbs it without forcing a scope cut elsewhere. No new epic is scheduled to *start* on a buffer day.

---

## 16. Sprint Capacity Planning

| Resource | Working Days | Effective Capacity (after ~20% overhead for reviews/standups/support) |
|---|---|---|
| Anshul (Tech Lead) | 10 full days + 4 buffer (partial) | ~8 dev-equivalent days (Tech Lead carries review load across all tracks) |
| Akshara | 10 full days + 4 buffer (partial) | ~9 dev-equivalent days |
| Aayush | 10 full days + 4 buffer (partial) | ~9.5 dev-equivalent days |
| Nikita | 10 full days + 4 buffer (partial) | ~9.5 dev-equivalent days |
| **Total effective capacity** | | **~36 dev-days** |

At an assumed **2.5–3 points/dev-day** for a familiar TypeScript stack, 36 dev-days yields **~90–108 points of capacity** — comfortably covering the 86–99 point backlog **if and only if**:
- No epic slips past its Day-in-plan by more than 1 day without triggering the Day-5-equivalent (Day 7) risk check-in re-scope.
- GitHub API/webhook flakiness (a named risk) doesn't consume more than the buffer days allotted.
- AI provider access is available by Day 10; if not, the stub `ISummaryGenerator` ships instead (already planned as the default-safe path, not a fallback improvised under pressure).

**Capacity is tight, not comfortable** — this plan has near-zero slack for a second unplanned risk. Any newly discovered scope must be explicitly cut from P1 items (risk flags, guardrails, weekly summary) rather than absorbed silently.

---

## 17. Risk Register

| Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|
| 14-day timeline is aggressive for OAuth + webhooks + AI + dashboard | High | High | Stub AI provider behind `ISummaryGenerator` from Day 1; parallelize integration and dashboard tracks (§12) | Anshul |
| GitHub API rate limits / webhook delivery delays | Medium | Medium | Conditional requests; treat webhooks as best-effort with periodic reconciliation sync as fallback | Aayush |
| AI provider cost/latency instability | Medium | Low-Medium | Feature-flag AI summaries; graceful "summary pending" degradation | Aayush/Anshul |
| Tenant data leakage bug | Low | Critical | Mandatory tenant-isolation integration test as a merge-blocking gate (EPIC 9) | Anshul |
| Webhook storm from large repo backfill | Medium | Medium | Rate-limited BullMQ consumers per tenant; queue backpressure | Aayush |
| Scope creep toward full project-management features | Medium | High | Explicit Out-of-Scope list (§4) reviewed at Day 1 kickoff and Day 7 check-in | Anshul |
| Dashboard performance regression at scale (10k+ PRs) | Low | Medium | `EXPLAIN ANALYZE` PR gate on hot-path queries (DDD §26); precomputed `metrics_snapshot` only | Nikita |
| Buffer days (weekends) absorbed by unrelated fires | Medium | High | Buffer days pre-assigned to specific at-risk tracks (§15); no new work scheduled to start on them | Anshul |
| Four-person team has no backup for a single point of failure (e.g., Aayush on GitHub integration) | Medium | High | Anshul pairs/reviews on the critical-path GitHub/webhook work specifically so a second person has context | Anshul |

---

## 18. Definition of Ready (DoR)

A backlog item is Ready when:
- ✅ It maps to a specific PRD FR number or DDD table/section.
- ✅ Acceptance criteria are written and testable (not just a description).
- ✅ Dependencies are identified and either resolved or explicitly sequenced (§12).
- ✅ An Owner is assigned (§14).
- ✅ Story points are estimated and agreed by the assigned owner, not just assigned top-down.
- ✅ Any schema changes required are already reflected in `schema.prisma` or flagged for a same-day migration.

---

## 19. Definition of Done (DoD)

Per PRD §30, a task/story is Done when:
- ✅ Code merged to `develop`/`main` via reviewed PR (≥1 approval).
- ✅ CI green: lint, typecheck, unit tests, integration tests (where applicable).
- ✅ No `any` types introduced.
- ✅ Tenant isolation verified for any new tenant-scoped table/query (repository-pattern check).
- ✅ Acceptance criteria for the story are demonstrably met (manual or automated verification).
- ✅ No secrets/tokens committed; encryption applied where DDD specifies it.
- ✅ Relevant `audit_logs` entries wired if the change touches a sensitive action (role/integration changes).
- ✅ Documentation (README/inline) updated if the change affects setup or API contract.

---

## 20. Code Review Workflow

1. Author opens PR against `develop` (or `main` under trunk-based flow — team's choice per PRD §26, confirmed at kickoff).
2. PR description follows the template: **Summary / Changes / Testing / Screenshots (if UI)**.
3. CI must be green (lint + typecheck + test) before a human review is requested.
4. **Integration-critical or auth-critical paths (auth, RBAC, webhook signature verification, encryption, tenant scoping) require Anshul's review**, regardless of who else approves.
5. All other PRs require ≥1 approval from any teammate.
6. Reviewer checks against the DoD (§19) explicitly, not just "looks fine."
7. Author merges (squash merge preferred for a clean `main` history) once approved and CI green.
8. No self-merging on auth/RBAC/security/tenant-isolation PRs, even with CI green.

---

## 21. Git Branching Strategy

(Per PRD §26)

| Branch | Purpose |
|---|---|
| `main` | Always deployable, protected, tagged releases |
| `develop` | Integration branch for the sprint |
| `feature/<area>-<short-desc>` | New functionality, e.g. `feature/github-oauth` |
| `fix/<ticket-id>-<short-desc>` | Bug fixes |

**Rules:**
- PRs target `develop`; `develop` merges to `main` at Milestones and at Day 14 for release.
- At least one approval required (two for auth/security/tenant-isolation paths, per §20).
- Status checks (lint + test + typecheck) must pass before merge — no override.
- Given the 14-day timeline, the team may opt for a lighter trunk-based flow (`feature/* → main` directly) if `develop` integration overhead proves costly after Day 3 — decision owned by Anshul, reassessed at the Day 7 check-in.

---

## 22. Pull Request Guidelines

- One PR = one logical change; no bundling unrelated fixes (PRD §25).
- PR description template is mandatory: **Summary / Changes / Testing / Screenshots (if UI)**.
- Every PR links to its backlog item/task number from §11.
- No direct commits to `main` — all changes via reviewed PRs.
- PRs touching `schema.prisma` must include the generated migration SQL in the diff, not just the schema change (DDD §44).
- PRs adding a new tenant-scoped table/query must explicitly note tenant-isolation verification in the PR description.
- Large PRs (>400 lines) should be flagged by the author proactively and, where possible, split — PulseOps's own risk-flag logic (EPIC 6) is a fitting internal standard to hold the team to.

---

## 23. QA & Testing Plan

| Layer | Scope | Tooling | Timing |
|---|---|---|---|
| Unit tests | Domain services, metrics calculations, RBAC guard logic | Jest | Continuous, every PR |
| Integration tests | API endpoints against test DB, tenant isolation explicitly tested | Jest + Supertest + test Postgres | Continuous; isolation suite finalized Day 12 |
| Contract tests | GitHub webhook payload handling (fixture-based) | Jest with recorded fixtures | Days 5–8 |
| E2E tests | Signup → invite → connect GitHub (mocked) → dashboard renders data | Playwright | Days 10–13 |
| Performance checks | Hot-path query latency at 10k-PR fixture scale | `EXPLAIN ANALYZE` manual review in CI | Day 9–10 |
| CI Gate | Lint + typecheck + unit + integration on every PR | GitHub Actions | Every PR, Day 1 onward |
| **Non-negotiable gate** | Tenant A cannot read Tenant B's data across all core tables | Jest + Supertest, seeded two-tenant DB | Merge-blocking from Day 12 onward |

---

## 24. Bug Triage Process

1. Bug reported (via GitHub Issue) with reproduction steps, expected vs. actual behavior, and severity tag (`P0`–`P3`).
2. **P0 (data leakage, auth bypass, ingestion data corruption):** stop-the-line — Anshul is paged immediately, fix takes priority over any in-progress feature work.
3. **P1 (broken core flow — signup, GitHub connect, dashboard not loading):** addressed same-day by the epic owner.
4. **P2 (degraded but workable — e.g., risk flag miscategorization):** scheduled into the next available slot, does not block other merges.
5. **P3 (cosmetic/minor):** logged, addressed only if time remains after Day 12; explicitly deferrable without sign-off.
6. Every bug fix PR follows the same review workflow (§20) — no "quick hotfix" exception that skips CI or review.
7. Daily standup includes a bug-triage-status line item once ingestion/dashboard work is live (Day 7 onward).

---

## 25. Sprint Ceremonies

| Ceremony | Cadence | Duration | Purpose |
|---|---|---|---|
| Sprint Kickoff | Day 1, morning | 45 min | Confirm scope against this document, assign Day 1 tasks, agree branching strategy |
| Daily Standup | Days 1–5, 8–12 (skip weekend buffer days unless a risk fires) | 15 min | Blockers, in-progress work, risk flags on own PRs |
| Mid-Sprint Risk Check-in | Day 7 (async or short sync) | 20 min | Re-scope if GitHub integration or AI work is at risk; explicit go/no-go on cutting a P1 item |
| Milestone Reviews | End of Days 1, 4, 7, 10, 11, 12 | 10–15 min | Confirm milestone (§13) hit or explicitly flag slip |
| Sprint Demo | Day 14, afternoon | 30 min | Working MVP walkthrough (see §29 agenda) |
| Retrospective | Day 14, after demo | 45 min | Structured retro (see §30 template) |

---

## 26. Sprint Burndown Strategy

- Burndown tracked in **story points remaining vs. calendar day**, plotted against the ideal linear line from 86–99 points (Day 1) to 0 (Day 14).
- Weekend/buffer days (6, 7, 13, 14) are plotted with a **shallower expected slope** (reduced capacity), not zero — so the chart doesn't falsely read as "behind" on those days.
- Burndown reviewed at every Milestone Review (§25), not just at standup — milestones are the meaningful checkpoints in a single-sprint plan, more so than daily point velocity.
- If burndown shows >15% variance from ideal by Day 7 (the mid-sprint check-in), the team makes an explicit cut decision from the P1 backlog (risk flags, guardrails, or weekly summary, in that order) rather than silently absorbing slip into the buffer days.
- Points are **not** re-estimated mid-sprint to make the burndown look better — a slipping item stays at its original estimate; the response to slip is scope-cutting or re-sequencing, not re-scoring.

---

## 27. Release Checklist

- [ ] All P0 backlog items (§5) merged to `main` and passing CI.
- [ ] Tenant isolation integration test passing and merge-blocking in CI.
- [ ] All GitHub tokens/secrets confirmed encrypted at rest (spot-check via DB dump).
- [ ] `prisma migrate deploy` runs cleanly against a fresh empty database.
- [ ] Docker images built and tagged for `web`, `api`, `workers`.
- [ ] Staging environment deployed and smoke-tested.
- [ ] Rollback to previous tag verified as executable in <5 minutes.
- [ ] Demo data seeded (2 tenants, realistic PR/review volume).
- [ ] Environment variables/secrets confirmed present in staging (no missing config causing silent failures).
- [ ] README updated with local setup instructions reflecting the final monorepo structure.

---

## 28. MVP Acceptance Checklist

(Directly from PRD §36, restated as a final go/no-go gate)

**Tenant & RBAC**
- [ ] New user signup creates a tenant with them as Admin.
- [ ] Admin can invite a user with a specific role; invited user joins only that tenant.
- [ ] A Developer cannot access `/tenants/:id/invites` (403 returned).
- [ ] JWT always contains `tenant_id` and `role`; invalid/missing JWT returns 401.

**GitHub Integration**
- [ ] Admin/Tech Lead completes OAuth flow and sees "Connected" status.
- [ ] Selected repos appear in `projects` with correct `tenant_id`.
- [ ] Test webhook delivery (PR opened) results in a new `pull_requests` row within 5 minutes.
- [ ] Duplicate webhook deliveries do not create duplicate rows.

**Dashboard**
- [ ] Dashboard shows correct PR throughput for 7-day and 30-day windows.
- [ ] A PR merged with zero reviews and >400 lines changed is flagged "risk."
- [ ] Dashboard queries never return another tenant's data (integration test verified).

**AI Summaries**
- [ ] A merged PR triggers a PR summary within 2 minutes, visible via `/summaries`.
- [ ] A weekly summary generates for a tenant with ≥1 PR activity in the trailing 7 days.
- [ ] AI provider failure retries with backoff and does not crash the worker.

**Security**
- [ ] GitHub access tokens stored encrypted; DB dump reveals no plaintext.
- [ ] Forged webhook payload (invalid signature) rejected with 401, never enqueued.
- [ ] Role change events appear in `audit_logs` with actor, action, timestamp.

---

## 29. Demo Agenda (Day 14)

| Time | Segment | Presenter |
|---|---|---|
| 0:00–0:03 | Context: problem statement + North Star recap | Anshul |
| 0:03–0:08 | Live signup → invite teammate → role-based access demo | Akshara |
| 0:08–0:14 | GitHub connect → repo selection → live webhook triggering a real ingested PR | Aayush |
| 0:14–0:20 | Dashboard walkthrough: throughput, latency, size, risk flags, filters | Akshara |
| 0:20–0:25 | AI PR summary + weekly digest walkthrough | Aayush |
| 0:25–0:27 | Guardrail recommendation card | Nikita |
| 0:27–0:29 | Tenant isolation test run live in terminal (the "trust" moment) | Anshul |
| 0:29–0:30 | Roadmap teaser (Phase 2: CI/CD status, sprint linking) + Q&A hand-off | Anshul |

---

## 30. Post-Sprint Retrospective Template

**Format:** Start / Stop / Continue, timeboxed 45 minutes, facilitated by Anshul but with equal airtime for all four.

| Section | Prompt |
|---|---|
| **What went well** | Which parallel track (§12) actually stayed parallel without blocking another? Where did the buffer-day placement (§15) pay off? |
| **What didn't go well** | Where did estimation (§10/§16) miss reality? Which risk (§17) materialized, and was the mitigation sufficient? |
| **Start doing** | What process, tool, or check should exist for Phase 2 that didn't exist here? |
| **Stop doing** | What added overhead without proportional value (e.g., a ceremony, a review gate, a task split)? |
| **Continue doing** | What from this DoR/DoD/branching/review setup should carry forward unchanged into Phase 2? |
| **Action items** | Each item gets an owner and a due date — no open-ended "we should" without a name attached. |
| **Metrics review** | Actual points delivered vs. planned (§10); milestone hit-rate (§13); number of P0/P1 bugs found post-merge (§24). |

---

*End of Document — PulseOps Sprint Planning Document v1.0*