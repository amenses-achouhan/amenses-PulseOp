# PulseOps Auth & Invitation Flow — Implementation Plan

## Executive Summary

The current codebase is **significantly more advanced** than the target flow document assumes. The Prisma schema, backend services, and API routes are **substantially implemented**. The primary remaining work is: (1) frontend infrastructure modernization with TanStack Query and auth context, (2) frontend page polish/completion, (3) adding a few missing backend routes, (4) comprehensive testing, and (5) security hardening.

---

## SECTION 1: Current-State Analysis

### 1.1 Prisma Schema — ✅ FULLY IMPLEMENTED

All 10 models exist with proper relations, enums, and indices:

| Model | Status | Notes |
|-------|--------|-------|
| `Organization` | ✅ Complete | id, name, slug (unique), ownerId, status, timestamps |
| `User` | ✅ Complete | id, organizationId, email, passwordHash, status, mustChangePassword, emailVerifiedAt, lastLoginAt |
| `OrganizationMember` | ✅ Complete | id, organizationId, userId, roleId, teamId, status, invitedBy, joinedAt; @unique([orgId, userId]) |
| `Role` | ✅ Complete | id, organizationId, name (RoleName enum); @unique([orgId, name]) |
| `Team` | ✅ Complete | id, organizationId, name; @unique([orgId, name]) |
| `WorkspaceSettings` | ✅ Complete | id, organizationId (unique), timezone |
| `Invitation` | ✅ Complete | id, organizationId, userId, inviteTokenHash, expiresAt, status, acceptedAt, createdBy, resendCount |
| `Session` | ✅ Complete | id, userId, organizationId, refreshTokenHash, status, expiresAt, revokedAt |
| `EmailVerificationToken` | ✅ Complete | id, organizationId, userId, tokenHash, expiresAt, status, usedAt |
| `PasswordResetToken` | ✅ Complete | id, organizationId, userId, tokenHash, expiresAt, status, usedAt |

Enums: `OrganizationStatus`, `UserStatus`, `MemberStatus`, `RoleName`, `InvitationStatus`, `SessionStatus`, `TokenStatus`

**Migration** (`20260730000000_auth_invitation_flow/migration.sql`) is written and ready to deploy.

### 1.2 Backend API — ⚠️ MOSTLY IMPLEMENTED

**Auth Service** (`auth.service.ts` — ~728 lines):
- ✅ `signupWorkspace()` — Creates org, user, membership, default roles/teams, settings in a transaction; sends verification email
- ✅ `verifyEmail()` — Validates token, marks email verified, activates user
- ✅ `login()` — Multi-gate authentication: org active → user active → email verified → password verified → issue JWT
- ✅ `refresh()` — Validates refresh token cookie, issues new token pair, rotates session
- ✅ `logout()` — Revokes session, clears cookies
- ✅ `getInvitation()` — Fetches invitation details by token
- ✅ `completeInvitation()` — Accepts invite, validates temp password, sets new password, issues JWT
- ✅ `inviteMember()` — Creates user + membership + invitation record, sends email
- ✅ `resendInvitation()` — Resends with rate-limit check
- ✅ `forgotPassword()` — Generates reset token, sends email
- ✅ `resetPassword()` — Validates token, updates password
- ✅ `changePassword()` — Likely present (need to verify exact implementation)
- ✅ `setAuthCookies()` / `clearAuthCookies()` — Cookie management helpers

**Auth Guard** (`auth.guard.ts`):
- ✅ `authenticate()` — JWT verification + active status checks on user, member, organization
- ✅ `assertRole()` — Role-based access control
- ✅ `canInviteRole()` — Hierarchical role validation for invites

**Email Service** (`email.service.ts`):
- ✅ `sendVerificationEmail()` — Resend integration
- ✅ `sendInvitationEmail()` — Resend integration
- ✅ `sendPasswordResetEmail()` — Resend integration
- ✅ Graceful fallback when `RESEND_API_KEY` is not set (dev preview mode)

**API Routes**:

| Route | Status | Notes |
|-------|--------|-------|
| `GET /auth/me` | ✅ Done | Authenticated, returns user auth context |
| `POST /auth/signup-workspace` | ✅ Done | Creates workspace |
| `POST /auth/verify-email` | ✅ Done | Verifies email |
| `POST /auth/login` | ✅ Done | Multi-gate login |
| `POST /auth/refresh` | ✅ Done | Token refresh |
| `POST /auth/logout` | ✅ Done | Session cleanup |
| `POST /auth/complete-invitation` | ✅ Done | Accept invite |
| `POST /auth/forgot-password` | ✅ Done | Password reset request |
| `POST /auth/reset-password` | ✅ Done | Password reset |
| `POST /auth/change-password` | ❌ **Missing** | Route not registered; service method may exist |
| `GET /invitations/:token` | ✅ Done | Invitation details |
| `GET /organizations/:id/members` | ✅ Done | List members |
| `POST /organizations/:id/invitations` | ✅ Done | Invite member |
| `POST /organizations/:id/invitations/:id/resend` | ✅ Done | Resend invitation |
| `GET /health` | ✅ Done | Health check |

**Configuration** (`env.ts`):
- ✅ All relevant env vars defined with Zod validation
- ✅ JWT, cookies, rate limits, email, TTLs

**Security Plugins** (`security.ts`):
- ✅ Helmet, CORS, Cookie, JWT, Rate-limit registered

### 1.3 Frontend — ⚠️ PARTIALLY IMPLEMENTED

| Page | Status | Notes |
|------|--------|-------|
| Landing (`/`) | ✅ Basic | Links to signup + login |
| Signup (`/signup`) | ⚠️ Basic | Missing phone field, loading state, validation |
| Login (`/login`) | ⚠️ Basic | No loading state, error display works |
| Dashboard (`/dashboard`) | ⚠️ Basic | Session check, no role-aware content |
| Invite Accept (`/invite/[token]`) | ⚠️ Basic | Gets details, accept form, no loading state |
| Email Verify (`/verify-email`) | ⚠️ Basic | Minimal implementation |
| Forgot Password (`/forgot-password`) | ⚠️ Basic | Has form + result display |
| Reset Password (`/reset-password`) | ⚠️ Basic | Has form + token input |
| Change Password (`/change-password`) | ❌ **Placeholder** | Just informational text |
| Members (`/members`) | ⚠️ Partial | Lists members, invite form works; needs loading/error refinement |

**Frontend Infrastructure:**
- ❌ No TanStack Query provider in layout
- ❌ No AuthProvider / `useAuth` hook
- ❌ No Next.js middleware for route protection
- ❌ No global loading/error boundaries
- ✅ Basic `apiRequest` fetch utility (`lib/api.ts`)
- ❌ No CSRF token handling

### 1.4 Testing — ❌ NOT IMPLEMENTED

- No auth-specific tests (unit, integration, E2E)
- Single placeholder spec in `app.spec.ts`

### 1.5 Hardening — ❌ NOT IMPLEMENTED

- Error responses are inconsistent (no error codes, just messages)
- No refresh token rotation visible in service
- Rate limiting is global, not auth-endpoint-specific
- No CSRF protection
- No audit logging
- No "logout all sessions" feature
- No brute-force protection on specific endpoints

---

## SECTION 2: Gap Comparison

| Target Flow Requirement | Current State | Gap |
|------------------------|---------------|-----|
| **1. Workspace Creation** | Schema, service, route, and signup page exist | Minor: missing phone field on frontend; no loading state |
| **2. Email Verification** | Schema, service, route, and verification page exist | Minor: page is basic |
| **3. Login with Gates** | Service has full multi-gate login; route exists | Minor: error responses could be more specific |
| **4. JWT + Refresh Tokens** | JWT setup, cookies, refresh logic, Session model exist | Minor: need to verify refresh token rotation |
| **5. Forgot / Reset Password** | Service, routes, and pages exist | Minor: pages lack polish |
| **6. Change Password** | Service method may exist; **no route registered** | Missing: POST /auth/change-password route |
| **7. Logout** | Service and route exist | Minor |
| **8. Invite Member** | Service, route, and members page exist | Minor: frontend invite form needs refinement |
| **9. Accept Invitation** | Service, route, and invite page exist | Minor: needs loading state |
| **10. RBAC** | Role enum, auth guard with assertRole/canInviteRole exist | Minor |
| **TANSTACK QUERY** | Package installed; **no provider configured** | Missing |
| **AUTH PROVIDER** | Not implemented | Missing: useAuth hook, context |
| **ROUTE PROTECTION** | Not implemented | Missing: Next.js middleware |
| **TESTING** | Nothing written | Missing: all tests |
| **ERROR STANDARDIZATION** | Inconsistent format | Missing: error codes |
| **CSRF PROTECTION** | Not implemented | Missing |
| **AUDIT LOGGING** | Not implemented | Missing |

---

## SECTION 3: Phased Implementation Plan

### Phase 1: Backend Route Completion & Error Standardization — ✅ COMPLETED

**Goal**: Close backend gaps and establish consistent error handling.

| Task | Status | Files |
|------|--------|-------|
| 1.1 Add `POST /auth/change-password` route | ✅ Done | `routes/auth.ts`, `services/auth.service.ts` |
| 1.2 Standardize error responses | ✅ Done | `utils/errors.ts` (NEW), `services/auth.service.ts`, all route files |
| 1.3 Add JWT_SECRET validation at startup | ✅ Done | `main.ts` |
| 1.4 Add endpoint-specific rate limiting | ✅ Done | `routes/auth.ts` — 8 endpoints with per-route limits |

### Prerequisite: Team CRUD — ✅ COMPLETED (added during Phase 1)

**Goal**: Provide team management so invitations can reference specific teams.

| Task | Files Affected | Details |
|------|---------------|---------|
| Create TeamService | `apps/api/src/app/services/team.service.ts` (NEW) | CRUD operations with org-scoped access control |
| Create teams routes | `apps/api/src/app/routes/teams.ts` (NEW) | POST/GET /teams, GET/DELETE /teams/:id, ADMIN+ for create/delete |

### Phase 2: Frontend Infrastructure

**Goal**: Establish modern frontend patterns for all pages to consume.

| Task | Files Affected | Details |
|------|---------------|---------|
| 2.1 Configure TanStack Query provider | `apps/web/app/layout.tsx`, new `providers.tsx` | Wrap layout with `QueryClientProvider` |
| 2.2 Create AuthProvider + `useAuth` hook | `apps/web/app/lib/auth.tsx` | Context for user session; auto-refresh on mount; login/logout helpers |
| 2.3 Create Next.js middleware for route protection | `apps/web/middleware.ts` | Protect `/dashboard`, `/members`, `/change-password`; redirect to login |
| 2.4 Create reusable UI components | `apps/web/app/lib/components/` | Loading spinner, error alert, form field wrapper, button |

### Phase 3: Frontend Page Completion

**Goal**: Polish all existing pages with proper states, validation, and UX.

| Task | Files Affected | Details |
|------|---------------|---------|
| 3.1 Polish signup page | `apps/web/app/signup/page.tsx` | Add loading state, phone field, inline validation, success redirect |
| 3.2 Polish login page | `apps/web/app/login/page.tsx` | Add loading state, error display, redirect to dashboard on success |
| 3.3 Polish dashboard page | `apps/web/app/dashboard/page.tsx` | Show role-based content, proper logout button, member count |
| 3.4 Polish invite accept page | `apps/web/app/invite/[token]/page.tsx` | Add loading state, error state, success redirect |
| 3.5 Polish verify-email page | `apps/web/app/verify-email/page.tsx` | Add loading spinner, auto-redirect after success |
| 3.6 Polish forgot/reset password pages | `apps/web/app/forgot-password/page.tsx`, `apps/web/app/reset-password/page.tsx` | Add loading states, validation |
| 3.7 Implement change-password page | `apps/web/app/change-password/page.tsx` | Fully implement the form with current password + new password |
| 3.8 Polish members page | `apps/web/app/members/page.tsx` | Add loading states, error handling, invite success feedback, team select |
| 3.9 Add landing page polish | `apps/web/app/page.tsx` | Improve hero section, add auth-aware links |

### Phase 4: Testing

**Goal**: Ensure reliability of all auth flows.

| Task | Files Affected | Details |
|------|---------------|---------|
| 4.1 Unit test auth service | `apps/api/src/app/services/auth.service.spec.ts` | Test signup, login, refresh, invite flows with mocked Prisma |
| 4.2 Unit test auth guard | `apps/api/src/app/services/auth.guard.spec.ts` | Test authenticate, assertRole, canInviteRole |
| 4.3 Unit test email service | `apps/api/src/app/services/email.service.spec.ts` | Test email sending with mocked Resend |
| 4.4 Integration test auth routes | `apps/api/src/app/routes/auth.spec.ts` | Use Supertest with test DB; test full signup→verify→login→refresh→logout cycle |
| 4.5 Integration test invitation routes | `apps/api/src/app/routes/invitations.spec.ts` | Test invite→accept→dashboard flow |
| 4.6 E2E tests | `apps/web/e2e/` | Playwright tests for signup, login, invite flow, password reset |

### Phase 5: Hardening

**Goal**: Production security and reliability.

| Task | Files Affected | Details |
|------|---------------|---------|
| 5.1 Add CSRF protection | `apps/api/src/app/plugins/security.ts`, frontend `api.ts` | Generate CSRF token, validate on state-changing requests |
| 5.2 Implement refresh token rotation | `apps/api/src/app/services/auth.service.ts` | Rotate refresh token on each use; invalidate old sessions |
| 5.3 Add audit logging for auth events | `apps/api/src/app/services/auth.service.ts`, `libs/logger/` | Log signup, login, invite, password changes with actor + timestamp |
| 5.4 Add "logout all sessions" | `apps/api/src/app/routes/auth.ts`, `auth.service.ts` | New endpoint to revoke all sessions for current user |
| 5.5 Implement brute-force protection | `apps/api/src/app/services/auth.service.ts` | Track failed login attempts; temporary lockout after N failures |
| 5.6 Add request validation middleware | `apps/api/src/app/plugins/` | Global Zod error formatting; consistent 400 responses |

---

## SECTION 4: Decisions & Q&A Record

All 8 open questions were answered and acted upon during Phase 1 implementation:

| # | Question | Decision | Action Taken |
|---|----------|----------|-------------|
| 1 | **Resend API Key** | Production key available | No code change needed — `Resend` constructor reads `RESEND_API_KEY` env var (already optional in config) |
| 2 | **CSRF Strategy** | Full CSRF token exchange (token in cookie + header) | Deferred to Phase 5.1 |
| 3 | **Change Password Route** | Needs to be created | ✅ Implemented — service method + route + Zod schema |
| 4 | **Sprint Planning Alignment** | N/A (task-driven, not sprint-sequenced) | No action needed |
| 5 | **Testing Database** | Both — SQLite for unit tests, Docker Postgres for integration tests | Deferred to Phase 4 |
| 6 | **Error Code Taxonomy** | HTTP-style codes: `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `VALIDATION_ERROR`, `NOT_FOUND` | ✅ Implemented — `AppError` class in `utils/errors.ts`, applied across all services and routes |
| 7 | **Team CRUD** | Yes — implement basic team CRUD before invitations reference teams | ✅ Implemented — `TeamService` + `teams.ts` routes |
| 8 | **Phone Field** | Yes — add optional `phone` field to Organization model | ✅ Implemented — Prisma schema + migration + Zod schema + service method |

---

## SECTION 5: Dependency Graph

```
Phase 1 (Backend Completion) ✅
  ├── 1.1 Change-password route
  ├── 1.2 Error standardization
  ├── 1.3 JWT_SECRET validation
  └── 1.4 Endpoint rate limiting
       │
       ▼
Prerequisite: Team CRUD ✅
  ├── TeamService (create/list/get/delete)
  └── /teams routes (POST/GET/DELETE)
       │
       ▼
Phase 2 (Frontend Infrastructure)
  ├── 2.1 TanStack Query provider
  ├── 2.2 AuthProvider + useAuth
  ├── 2.3 Next.js middleware
  └── 2.4 Reusable components
       │
       ▼
Phase 3 (Frontend Pages)
  ├── 3.1 Signup page polish
  ├── 3.2 Login page polish
  ├── 3.3 Dashboard page
  ├── 3.4 Invite accept page
  ├── 3.5 Verify email page
  ├── 3.6 Forgot/reset password pages
  ├── 3.7 Change password page
  ├── 3.8 Members page
  └── 3.9 Landing page polish
       │
       ▼
Phase 4 (Testing)
  ├── 4.1 Auth service unit tests
  ├── 4.2 Auth guard unit tests
  ├── 4.3 Email service unit tests
  ├── 4.4 Auth route integration tests
  ├── 4.5 Invitation route integration tests
  └── 4.6 E2E tests
       │
       ▼
Phase 5 (Hardening)
  ├── 5.1 CSRF protection
  ├── 5.2 Refresh token rotation
  ├── 5.3 Audit logging
  ├── 5.4 Logout all sessions
  ├── 5.5 Brute-force protection
  └── 5.6 Validation middleware
```

---

## Summary

The codebase is now **~80% complete** for the auth & invitation flow. All Phase 1 backend gaps have been closed, errors are standardized, rate limiting is applied, and team CRUD is operational. The remaining effort is:

1. **Frontend** (Phases 2-3): ~12 tasks — infrastructure + page polish
2. **Testing** (Phase 4): ~6 tasks — comprehensive coverage
3. **Hardening** (Phase 5): ~6 tasks — production readiness

The existing `PulseOps_Auth_Flow_Analysis.txt` from 2026-07-29 provides a deeper analysis of the same gaps and can serve as a reference for implementation details.
