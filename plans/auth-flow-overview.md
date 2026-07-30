# PulseOps Authentication Flow — Comprehensive Overview

## Executive Summary

PulseOps implements a **multi-tenant**, **cookie-based**, **JWT + refresh-token** authentication system built on a **Fastify** backend (API) and a **Next.js** frontend (web). Each user belongs to exactly one organization (workspace). Authentication is scoped within an organization context — a user's email is unique **per organization** (composite unique constraint on `[organizationId, email]`).

The system supports:

- Workspace signup (creates org + owner user + default team + roles)
- Email verification (required before first login)
- Password-based login with JWT access + refresh token rotation
- Session management (refresh token rotation, automatic revocation)
- Password reset via email token
- Authenticated password change (revokes all existing sessions)
- Invitation-based user onboarding (temporary password + forced password change)
- Role-based access control (OWNER, ADMIN, PROJECT_MANAGER, TECH_LEAD, DEVELOPER)

---

## Data Model Overview

All auth-related models are defined in [`org/prisma/schema.prisma`](org/prisma/schema.prisma).

### Enums

| Enum | Values | Purpose |
|------|--------|---------|
| `OrganizationStatus` | `ACTIVE`, `SUSPENDED`, `DEACTIVATED` | Org lifecycle state |
| `UserStatus` | `PENDING_INVITATION`, `INVITED`, `PASSWORD_CHANGED`, `ACTIVE`, `SUSPENDED`, `DEACTIVATED` | User lifecycle state |
| `MemberStatus` | `INVITED`, `ACTIVE`, `SUSPENDED`, `DEACTIVATED` | Membership lifecycle |
| `RoleName` | `OWNER`, `ADMIN`, `PROJECT_MANAGER`, `TECH_LEAD`, `DEVELOPER` | Hierarchical roles |
| `InvitationStatus` | `PENDING`, `ACCEPTED`, `EXPIRED`, `REVOKED` | Invitation lifecycle |
| `SessionStatus` | `ACTIVE`, `REVOKED`, `EXPIRED` | Refresh session lifecycle |
| `TokenStatus` | `PENDING`, `USED`, `EXPIRED` | Email verification & password reset token lifecycle |

### Models

**`Organization`** — Tenant/workspace. Key fields: `id`, `name`, `slug` (unique), `phone`, `ownerId`, `status`. Relations: `users`, `members`, `roles`, `teams`, `settings`, `invitations`, `sessions`, `emailVerificationToken`, `passwordResetTokens`.

**`User`** — User account. Scoped to an organization via `organizationId`. Key fields: `id`, `organizationId`, `name`, `email`, `passwordHash`, `status`, `mustChangePassword`, `emailVerifiedAt`, `lastLoginAt`. Unique constraint: `@@unique([organizationId, email])`. Relations: `organization`, `ownedOrganizations`, `memberships`, `invitations`, `sessions`, `emailVerificationTokens`, `passwordResetTokens`.

**`OrganizationMember`** — Join table linking `User` to `Organization` with a `Role` and optional `Team`. Key fields: `id`, `organizationId`, `userId`, `roleId`, `teamId`, `status`, `invitedBy`, `joinedAt`. Unique constraint: `@@unique([organizationId, userId])`.

**`Role`** — Organization-scoped role. Key fields: `id`, `organizationId`, `name` (RoleName). Unique constraint: `@@unique([organizationId, name])`. Five roles seeded on org creation: OWNER, ADMIN, PROJECT_MANAGER, TECH_LEAD, DEVELOPER.

**`Team`** — Optional team grouping within an org. Key fields: `id`, `organizationId`, `name`. A "Default" team is created on signup.

**`Session`** — Refresh-token session. Key fields: `id`, `userId`, `organizationId`, `refreshTokenHash` (unique), `status`, `expiresAt`, `revokedAt`. Indexed on `[userId, status]`.

**`Invitation`** — User invitation flow. Key fields: `id`, `organizationId`, `userId`, `inviteTokenHash` (unique), `expiresAt`, `status`, `acceptedAt`, `createdBy`, `resendCount`. Indexed on `[organizationId, status]` and `[userId]`.

**`EmailVerificationToken`** — One-time use email verification. Key fields: `id`, `organizationId`, `userId`, `tokenHash` (unique), `status`, `expiresAt`, `usedAt`.

**`PasswordResetToken`** — One-time use password reset. Key fields: `id`, `organizationId`, `userId`, `tokenHash` (unique), `status`, `expiresAt`, `usedAt`.

---

## Backend Architecture

### Route Registration

Routes are auto-loaded from [`org/apps/api/src/app/routes/`](org/apps/api/src/app/routes/) via `@fastify/autoload` in [`org/apps/api/src/app/app.ts`](org/apps/api/src/app/app.ts:8). The `authRoutes` function at [`org/apps/api/src/app/routes/auth.ts`](org/apps/api/src/app/routes/auth.ts:50) registers all endpoints on a `FastifyInstance`.

### Plugin Chain

[`org/apps/api/src/app/app.ts`](org/apps/api/src/app/app.ts:7) registers plugins first, then routes. The security plugin at [`org/apps/api/src/app/plugins/security.ts`](org/apps/api/src/app/plugins/security.ts:9) registers:

1. **helmet** — Security headers
2. **cors** — Configured with `FRONTEND_URL` and `credentials: true`
3. **cookie** — Cookie parsing
4. **jwt** — JWT signing/verification using `JWT_SECRET`
5. **rate-limit** — Global rate limiting (default: 10 req / 1 min window)

The Prisma plugin at [`org/apps/api/src/app/plugins/prisma.ts`](org/apps/api/src/app/plugins/prisma.ts:4) decorates the Fastify instance with `app.prisma`.

### Configuration

[`org/apps/api/src/app/config/env.ts`](org/apps/api/src/app/config/env.ts:1) uses Zod to validate environment variables:

| Variable | Default | Purpose |
|----------|---------|---------|
| `JWT_SECRET` | `dev-only-jwt-secret-change-me` | JWT signing key |
| `ACCESS_TOKEN_TTL_SECONDS` | 900 (15 min) | Access token lifetime |
| `REFRESH_TOKEN_TTL_SECONDS` | 604800 (7 days) | Refresh token lifetime |
| `INVITATION_TTL_HOURS` | 72 | Invitation expiry |
| `EMAIL_VERIFICATION_TTL_HOURS` | 24 | Verification token expiry |
| `PASSWORD_RESET_TTL_MINUTES` | 60 | Reset token expiry |
| `FRONTEND_URL` | `http://localhost:3001` | CORS origin + email links |
| `COOKIE_SECURE` | true in production | Secure cookie flag |
| `RESEND_API_KEY` | optional | Resend.com API key for email |

Cookie names are exported as [`authCookieNames`](org/apps/api/src/app/config/env.ts:28):
- `pulseops_access` — Access token
- `pulseops_refresh` — Refresh token

---

## Backend Flow for Each Endpoint

### 1. Signup: `POST /auth/signup-workspace`

**Route** ([`routes/auth.ts:65`](org/apps/api/src/app/routes/auth.ts:65)):
- Rate limit: 3 req / 1 minute
- Validates body with `signupSchema` (organizationName, workspaceSlug, name?, email, password, phone?)

**Service** ([`auth.service.ts:56`](org/apps/api/src/app/services/auth.service.ts:56) — `signupWorkspace()`):
1. Normalizes email (lowercase + trim), slugifies workspaceSlug, hashes password with argon2id
2. Generates random verification token (32 bytes, base64url), SHA-256 hashes it for storage
3. Runs a Prisma `$transaction`:
   - Creates `Organization` with given name, slug, phone
   - Seeds 5 roles: OWNER, ADMIN, PROJECT_MANAGER, TECH_LEAD, DEVELOPER
   - Creates "Default" `Team`
   - Creates `User` with status `ACTIVE`, `emailVerifiedAt: null`
   - Creates `OrganizationMember` with OWNER role, linked to Default team, status ACTIVE
   - Sets `organization.ownerId` to the new user
   - Creates `WorkspaceSettings` (default timezone: UTC)
   - Creates `EmailVerificationToken` with SHA-256 hash of token, 24h expiry
4. Sends verification email via `emailService.sendVerificationEmail()` (Resend.com or dev preview)
5. Returns `{ organization, user (public), memberId, email }` with HTTP 201

### 2. Verify Email: `POST /auth/verify-email`

**Route** ([`routes/auth.ts:85`](org/apps/api/src/app/routes/auth.ts:85)):
- Rate limit: 5 req / 1 minute
- Validates body with `tokenSchema` (token: string)

**Service** ([`auth.service.ts:161`](org/apps/api/src/app/services/auth.service.ts:161) — `verifyEmail()`):
1. SHA-256 hashes the provided token
2. Looks up `EmailVerificationToken` by `tokenHash`, includes user and organization
3. Validates: token exists AND status is `PENDING`
4. Validates: token has not expired (`expiresAt > now()`)
5. Runs Prisma `$transaction`:
   - Marks token as `USED` with `usedAt` timestamp
   - Sets `user.emailVerifiedAt` to current timestamp
6. Returns `{ user, organization }`

### 3. Login: `POST /auth/login`

**Route** ([`routes/auth.ts:104`](org/apps/api/src/app/routes/auth.ts:104)):
- Rate limit: 5 req / 1 minute
- Validates body with `loginSchema` (organizationSlug, email, password)

**Service** ([`auth.service.ts:195`](org/apps/api/src/app/services/auth.service.ts:195) — `login()`):
1. Slugifies `organizationSlug`, looks up `Organization` by slug
2. Validates: organization exists, status is `ACTIVE`
3. Looks up `User` by `[organizationId, email]` composite key, includes active membership with role
4. Validates chain:
   - User exists → throw `NOT_FOUND`
   - Membership is `ACTIVE` → throw `FORBIDDEN`
   - User status is `ACTIVE` → throw `FORBIDDEN`
   - Email is verified (`emailVerifiedAt` is not null) → throw `FORBIDDEN`
   - Password matches (argon2 verify) → throw `VALIDATION_ERROR`
5. Updates `user.lastLoginAt`
6. Calls `issueAuthCookies()` which:
   - Signs JWT access token (sub=userId, payload: organizationId, memberId, role, email) with configurable TTL (default 15 min)
   - Generates random refresh token (32 bytes base64url), SHA-256 hashes it
   - Creates `Session` record with `refreshTokenHash`, status `ACTIVE`, expiry = 7 days
   - Sets `pulseops_access` and `pulseops_refresh` cookies (httpOnly, sameSite=lax, secure if production, path=/)
7. Returns `{ user, organization, member }`

### 4. Refresh: `POST /auth/refresh`

**Route** ([`routes/auth.ts:123`](org/apps/api/src/app/routes/auth.ts:123)):
- Rate limit: 10 req / 1 minute
- Reads refresh token from `request.cookies.pulseops_refresh`

**Service** ([`auth.service.ts:264`](org/apps/api/src/app/services/auth.service.ts:264) — `refresh()`):
1. Validates: refresh token is present in cookies → throw `UNAUTHORIZED`
2. SHA-256 hashes the refresh token, looks up `Session` by `refreshTokenHash`, includes user and organization
3. Validates: session exists, status is `ACTIVE`, not expired, user.status is `ACTIVE`, organization.status is `ACTIVE` → throw `UNAUTHORIZED`
4. Looks up active `OrganizationMember` for the session's user+org
5. **Revokes the old session** (status → `REVOKED`, revokedAt → now())
6. Calls `issueAuthCookies()` — **token rotation**: issues new access + refresh tokens, creating a new Session
7. Returns `{ refreshed: true }`

### 5. Logout: `POST /auth/logout`

**Route** ([`routes/auth.ts:145`](org/apps/api/src/app/routes/auth.ts:145)):
- No rate limit (or uses global default)
- Reads refresh token from cookie

**Service** ([`auth.service.ts:313`](org/apps/api/src/app/services/auth.service.ts:313) — `logout()`):
1. If refresh token is present, SHA-256 hashes it and revokes matching ACTIVE sessions
2. Clears both auth cookies via `clearAuthCookies()`
3. Returns `{ loggedOut: true }`

### 6. Forgot Password: `POST /auth/forgot-password`

**Route** ([`routes/auth.ts:197`](org/apps/api/src/app/routes/auth.ts:197)):
- Rate limit: 2 req / 1 hour
- Validates body with `forgotPasswordSchema` (organizationSlug, email)

**Service** ([`auth.service.ts:600`](org/apps/api/src/app/services/auth.service.ts:600) — `forgotPassword()`):
1. Looks up organization by slugified slug
2. **Security measure**: If org not found, returns `{ accepted: true }` — prevents email enumeration
3. Looks up user by `[organizationId, email]`
4. **Security measure**: If user not found or not ACTIVE, returns `{ accepted: true }`
5. Creates `PasswordResetToken` with SHA-256 hash, 60 min expiry
6. Sends password reset email with link: `FRONTEND_URL/reset-password?token=<raw_token>`
7. Returns `{ accepted: true, email }`

### 7. Reset Password: `POST /auth/reset-password`

**Route** ([`routes/auth.ts:216`](org/apps/api/src/app/routes/auth.ts:216)):
- Rate limit: 3 req / 1 hour
- Validates body with `resetPasswordSchema` (token, newPassword)

**Service** ([`auth.service.ts:641`](org/apps/api/src/app/services/auth.service.ts:641) — `resetPassword()`):
1. SHA-256 hashes the token, looks up `PasswordResetToken`, includes user
2. Validates: token exists and status is `PENDING` → throw `VALIDATION_ERROR`
3. Validates: token not expired → marks as `EXPIRED`, throw `VALIDATION_ERROR`
4. Validates: user.status is `ACTIVE` → throw `FORBIDDEN`
5. Runs Prisma `$transaction`:
   - Updates user's `passwordHash` with new argon2-hashed password
   - Marks token as `USED` with `usedAt`
   - **Revokes ALL active sessions** for this user (security: force re-login after reset)
6. Returns `{ reset: true }`

### 8. Change Password: `POST /auth/change-password`

**Route** ([`routes/auth.ts:168`](org/apps/api/src/app/routes/auth.ts:168)):
- **Authenticated** (preHandler: `authenticate`)
- Rate limit: 5 req / 1 minute
- Validates body with `changePasswordSchema` (currentPassword, newPassword)

**Service** ([`auth.service.ts:680`](org/apps/api/src/app/services/auth.service.ts:680) — `changePassword()`):
1. Looks up user by `userId` + `organizationId`
2. Validates: user exists → throw `NOT_FOUND`
3. Validates: user.status is `ACTIVE` → throw `FORBIDDEN`
4. Verifies current password with argon2 → throw `VALIDATION_ERROR`
5. Runs Prisma `$transaction`:
   - Updates `passwordHash`
   - **Revokes ALL active sessions** (same security as reset-password)
6. Returns `{ changed: true }`

### 9. Me (get current user): `GET /auth/me`

**Route** ([`routes/auth.ts:53`](org/apps/api/src/app/routes/auth.ts:53)):
- **Authenticated** (preHandler: `authenticate`)
- Returns `request.auth` object directly

The `authenticate` guard (see below) populates `request.auth` which is returned as `{ auth: { userId, organizationId, memberId, role, email } }`.

---

## Auth Guard and Middleware Chain

### Backend Guard: [`org/apps/api/src/app/services/auth.guard.ts`](org/apps/api/src/app/services/auth.guard.ts)

**`authenticate(app, request, reply)`** — Used as `preHandler` on protected routes:
1. Reads `pulseops_access` cookie from `request.cookies`
2. If no cookie → HTTP 401 `Authentication required`
3. Verifies JWT with `app.jwt.verify(token)` — decodes payload `{ sub, organizationId, memberId, role, email }`
4. Queries `OrganizationMember` with joined checks:
   - member.id = payload.memberId
   - member.userId = payload.sub
   - member.organizationId = payload.organizationId
   - member.status = `ACTIVE`
   - organization.status = `ACTIVE`
   - user.status = `ACTIVE`
5. If no matching member → HTTP 401 `Session is no longer active`
6. Populates `request.auth = { userId, organizationId, memberId, role, email }`
7. On JWT verify failure → HTTP 401 `Invalid or expired token`

**`assertRole(request, reply, allowed)`** — Role-checking utility:
- Returns false with HTTP 401 if no `request.auth`
- Returns false with HTTP 403 if `request.auth.role` not in `allowed` list
- Returns true if authorized

**`canInviteRole(inviterRole, targetRole)`** — Hierarchical role check for invitations:
- OWNER can invite any role (up to OWNER)
- ADMIN can invite roles with rank < ADMIN (i.e., PROJECT_MANAGER, TECH_LEAD, DEVELOPER)

**Role hierarchy** (ranked):
| Role | Rank |
|------|------|
| OWNER | 5 |
| ADMIN | 4 |
| PROJECT_MANAGER | 3 |
| TECH_LEAD | 2 |
| DEVELOPER | 1 |

### Frontend Middleware: [`org/apps/web/middleware.ts`](org/apps/web/middleware.ts)

Next.js Edge Middleware that runs before page load:

1. Checks `request.cookies.get('pulseops_access')` value
2. **Protected paths**: `/dashboard`, `/members`, `/change-password` — if no cookie, redirect to `/login?redirect=<path>`
3. **Auth paths**: `/login`, `/signup` — if cookie present, redirect to `/dashboard`
4. Matcher configured for: `/dashboard/:path*`, `/members/:path*`, `/change-password/:path*`, `/login`, `/signup`

---

## Cookie and JWT Strategy

### Cookie Configuration

| Cookie | Name | httpOnly | sameSite | secure | path | maxAge |
|--------|------|----------|----------|--------|------|--------|
| Access | `pulseops_access` | true | lax | true in prod | `/` | 900s (15 min) |
| Refresh | `pulseops_refresh` | true | lax | true in prod | `/` | 604800s (7 days) |

- Both cookies are set/cleared server-side by Fastify via `@fastify/cookie`
- `httpOnly: true` prevents XSS access
- `sameSite: 'lax'` provides CSRF protection while allowing top-level navigation
- `secure` is `true` in production (requires HTTPS)

### JWT Access Token

- **Algorithm**: HS256 (symmetric, signed with `JWT_SECRET`)
- **Payload**: `sub` (userId), `organizationId`, `memberId`, `role`, `email`
- **TTL**: 15 minutes (configurable via `ACCESS_TOKEN_TTL_SECONDS`)
- **Verification**: On every protected request via `authenticate` guard
- **State**: Stateless (no DB lookup for the token itself), but guard does verify member/user/org status in DB

### Refresh Token

- **Format**: Random 32 bytes, base64url-encoded
- **Storage**: SHA-256 hash stored in `Session` table
- **TTL**: 7 days (configurable via `REFRESH_TOKEN_TTL_SECONDS`)
- **Rotation**: On each refresh, the old session is revoked and a new one is created
- **Revocation triggers**: Password reset, password change, explicit logout, session expiry
- **Scope**: Tied to a specific user+organization combination

### Token Flow

```
Login → Issue access JWT + refresh token → Set cookies
       ↓
API Request → Read access cookie → Verify JWT → Authenticate → Process request
       ↓ (if JWT expired)
Refresh → Read refresh cookie → Verify session → Revoke old → Issue new pair
       ↓ (if refresh expired or revoked)
Redirect to /login
```

---

## Error Handling Approach

### Backend: [`org/apps/api/src/app/utils/errors.ts`](org/apps/api/src/app/utils/errors.ts)

**`AppError`** class:
- Extends `Error`
- Constructor takes `code` (string) and `message` (string)
- Used throughout `AuthService` to throw typed errors

**`errorResponse(error)`** function:
- If `AppError` → returns `{ error: message, code: code }`
- If generic `Error` → returns `{ error: message, code: 'INTERNAL_ERROR' }`
- Otherwise → returns `{ error: 'Request failed', code: 'INTERNAL_ERROR' }`

**Error codes used in auth service**:
| Code | HTTP Status | Usage |
|------|-------------|-------|
| `VALIDATION_ERROR` | 400 | Invalid input, wrong password, expired/invalid token |
| `NOT_FOUND` | 400 | User/org not found |
| `FORBIDDEN` | 403 | Inactive account/org, missing email verification |
| `UNAUTHORIZED` | 401 | Missing/invalid/expired refresh token |
| `CONFLICT` | 409 | Duplicate invitation, resend limit reached |

Each route handler wraps the service call in try/catch and maps `AppError` to appropriate HTTP status:
- `POST /auth/signup-workspace`, verify-email, complete-invitation, forgot-password, change-password, reset-password → HTTP 400
- `POST /auth/login` → HTTP 401
- `POST /auth/refresh` → HTTP 401
- `GET /auth/me` → HTTP 401 (from guard or handler)

### Frontend: [`org/apps/web/app/lib/api.ts`](org/apps/web/app/lib/api.ts)

**`ApiError`** class:
- Extends `Error`
- Carries `code`, `message`, `status` from the API response

**`apiRequest`** function:
- Calls the API with `credentials: 'include'` (sends cookies)
- Parses JSON response
- If `!response.ok`, throws `ApiError` with `data.code`, `data.error`, `response.status`
- Returns typed data on success

---

## Frontend Flows

### Client Architecture

- **Provider tree** ([`org/apps/web/app/lib/providers.tsx`](org/apps/web/app/lib/providers.tsx)): `QueryClientProvider` (React Query) wraps `AuthProvider`
- **Auth context** ([`org/apps/web/app/lib/auth.tsx`](org/apps/web/app/lib/auth.tsx)): Stores `user` state (or null), exposes `login`, `logout`, `refresh`
- **API client** ([`org/apps/web/app/lib/api.ts`](org/apps/web/app/lib/api.ts)): Generic `fetch` wrapper with cookie support
- **Components** ([`org/apps/web/app/lib/components.tsx`](org/apps/web/app/lib/components.tsx)): Shared UI primitives (Button, Input, ErrorAlert, LoadingSpinner, FormField)

### Login Page ([`org/apps/web/app/login/page.tsx`](org/apps/web/app/login/page.tsx))

1. User fills in: workspace slug, email, password
2. On submit, calls `useAuth().login(organizationSlug, email, password)`
3. `login()` calls `POST /auth/login` via `apiRequest()`, then calls `refresh()` (hits `GET /auth/me`)
4. On success, `router.push('/dashboard')`
5. On error, displays error message
6. Links to: Forgot password, Sign up

### Signup Page ([`org/apps/web/app/signup/page.tsx`](org/apps/web/app/signup/page.tsx))

1. User fills in: organization name, workspace slug, full name, business email, phone, password
2. On submit, calls `POST /auth/signup-workspace` directly (no auth context)
3. On success, shows confirmation message with email preview (dev mode)
4. On error, displays error message
5. Links to: Login

### Verify Email Page ([`org/apps/web/app/verify-email/page.tsx`](org/apps/web/app/verify-email/page.tsx))

1. On mount, reads `token` from URL query string
2. If no token, shows error
3. Calls `POST /auth/verify-email` with the token
4. On success, shows "Email verified" message, auto-redirects to `/login` after 3 seconds
5. On error, shows error message
6. Provides manual "Sign in now" link

### Forgot Password Page ([`org/apps/web/app/forgot-password/page.tsx`](org/apps/web/app/forgot-password/page.tsx))

1. User fills in: workspace slug, email
2. Calls `POST /auth/forgot-password`
3. On success, shows generic "If an active account exists, reset instructions were sent." message (prevents enumeration)
4. On error, shows error
5. Links to: Login

### Reset Password Page ([`org/apps/web/app/reset-password/page.tsx`](org/apps/web/app/reset-password/page.tsx))

1. Reads `token` from URL query string (also allows manual input)
2. User fills in: token (auto-populated), new password
3. Calls `POST /auth/reset-password`
4. On success, shows "Password reset. You can sign in now."
5. On error, shows error
6. Links to: Login

### Change Password Page ([`org/apps/web/app/change-password/page.tsx`](org/apps/web/app/change-password/page.tsx))

1. Protected page — checks `useAuth()` for user, redirects to `/login` if not authenticated
2. User fills in: current password, new password
3. Calls `POST /auth/change-password` (authenticated via cookies)
4. On success, shows "Password changed successfully."
5. Catches `ApiError` with code `VALIDATION_ERROR` specifically (wrong current password)
6. Links to: Dashboard

### Dashboard Page ([`org/apps/web/app/dashboard/page.tsx`](org/apps/web/app/dashboard/page.tsx))

1. Uses `useAuth()` to check authentication
2. If loading, shows spinner
3. If not authenticated after loading, redirects to `/login`
4. Displays user email and role
5. "Sign out" button calls `logout()` then redirects to `/login`
6. Links to: Members, Change Password

### Invite Page ([`org/apps/web/app/invite/[token]/page.tsx`](org/apps/web/app/invite/[token]/page.tsx))

1. On mount, reads token from route params
2. Fetches invitation details via `GET /invitations/:token` (shows email, org name, expiry)
3. User fills in: temporary password (from email), new password
4. Calls `POST /auth/complete-invitation`
5. On success, redirects to `/dashboard`

### Auth Context Lifecycle ([`org/apps/web/app/lib/auth.tsx`](org/apps/web/app/lib/auth.tsx))

1. On mount (`useEffect`), calls `refresh()` then sets `loading = false`
2. `refresh()` calls `GET /auth/me` — if successful, sets `user`; if fails, sets `user = null`
3. `login()` calls POST, then `refresh()` to populate user state
4. `logout()` calls POST, then sets `user = null` immediately

---

## Key Observations and Potential Issues

### Strengths

1. **Token rotation**: Refresh tokens are one-time-use — each refresh issues a new pair and revokes the old session. Limits window for token theft.
2. **Multi-session revocation**: Password reset and password change revoke ALL active sessions, forcing global re-authentication.
3. **Email enumeration prevention**: Forgot-password returns `{ accepted: true }` regardless of whether the email exists, preventing user enumeration.
4. **Cookie security**: httpOnly + sameSite=lax + secure-in-production provides good baseline protection against XSS and CSRF.
5. **Rate limiting**: Per-endpoint rate limits with different windows (1 min for login/signup, 1 hour for password resets).
6. **Input validation**: Zod schemas validate all inputs at the route level before reaching the service.

### Potential Issues & Risks

1. **No explicit logout from middleware**: The Next.js middleware only checks for cookie presence, not validity. If a user logs out (cookies cleared), the middleware correctly redirects. But there's no periodic refresh or token validation at the middleware level — a stale access token that's past its 15-minute TTL would still pass the middleware check (it only checks for cookie existence, not JWT validity). The actual JWT verification happens on the API side.

2. **Access token vs. refresh token lifespan**: The access token has a 15-minute TTL. After that, the client needs to call `/auth/refresh`. However, the frontend `AuthContext` does NOT implement automatic refresh-token logic — it only calls `/auth/me` once on mount. If the access token expires while the user is on a page, API calls will fail. There's no refresh-interceptor pattern.

3. **No refresh call on 401**: The frontend API client (`api.ts`) does not intercept 401 responses to automatically attempt a token refresh. Any API call that gets a 401 will simply throw `ApiError` — the calling component must handle this. The dashboard page only checks auth state on mount, not on API failures.

4. **Auth context loading state**: The `AuthProvider`'s initial `loading` state (`true` by default) means all consumer pages must handle the loading state. If `/auth/me` fails (e.g., network error), `user` is set to `null` and `loading` to `false`, which could cause a flash redirect to `/login` before the user has a chance to interact.

5. **Missing CSRF protection**: While `sameSite: 'lax'` provides some CSRF protection, there's no explicit CSRF token mechanism. This is a trade-off for simplicity but may not be sufficient for all threat models.

6. **Refresh token in cookie only**: The `/auth/refresh` and `/auth/logout` endpoints read the refresh token exclusively from cookies. This is secure but means the refresh endpoint cannot be called cross-origin (cookie won't be sent), which is generally correct behavior.

7. **No device/browser tracking on sessions**: The `Session` model doesn't store user-agent, IP address, or any device fingerprint. This makes it harder to detect token theft or show active sessions to the user.

8. **Password history not tracked**: There's no password history mechanism to prevent password reuse.

9. **Email service resilience**: When `RESEND_API_KEY` is not configured, the email service returns `{ delivered: false, preview }`. The application continues without errors, but email-dependent flows (verification, password reset, invitations) become non-functional in production. There's no fallback email provider.

10. **Invitation flow temporary password exposure**: The temporary password is sent in plain text via email and displayed in the dev preview. While common practice, this is a weakness — if email is intercepted, the recipient can accept the invitation.

11. **No email verification requirement for invited users**: Invited users bypass email verification entirely — they accept via invitation token + temporary password. This is by design but means invited users have no verified email on record.

12. **Missing `@@index` on `Session.expiresAt`**: The Session model has `@@index([userId, status])` but no index on `expiresAt` alone. As sessions accumulate, the cleanup query (if any) could become slow.

13. **User status `PASSWORD_CHANGED` unused**: The `UserStatus` enum includes `PASSWORD_CHANGED` but this value is never set in the auth service. Users transition from `INVITED` → `ACTIVE` via `completeInvitation()`, or start as `ACTIVE` via signup.

14. **No account lockout on failed login**: The system has rate limiting but no exponential backoff or account lockout after N failed login attempts.

15. **`mustChangePassword` flag not enforced**: The `User` model has `mustChangePassword` but it's only set to `false` on creation and never checked during authentication. It's probably intended for the invitation flow but is not actually enforced.

---

## Architecture Diagram

```mermaid
flowchart TD
    subgraph Frontend [Next.js App]
        MW[Middleware\nCheck pulseops_access cookie]
        AC[AuthProvider\nuseEffect: GET /auth/me]
        API[apiRequest\nfetch with credentials=include]
        Pages[Login/Signup/Dashboard/...]
    end

    subgraph Backend [Fastify API]
        RT[Route: auth.ts\nZod validation]
        AS[AuthService\nBusiness logic]
        AG[Auth Guard\nJWT verify + DB check]
        ES[EmailService\nResend.com]
    end

    subgraph Data [PostgreSQL via Prisma]
        DB[(Organization/User/\nMember/Session/Token)]
    end

    Pages --> API
    API --> MW
    MW -->|no token + protected| LoginRedirect
    MW -->|token + auth page| DashRedirect
    MW -->|proceed| RT
    
    RT -->|authenticated routes| AG
    AG -->|verify JWT + check DB| DB
    AG -->|populate request.auth| RT
    
    RT --> AS
    AS --> DB
    AS --> ES

    AC --> API
    API -->|GET /auth/me| RT
```

### Request Lifecycle: Protected API Call

```mermaid
sequenceDiagram
    participant Client as Browser/Next.js
    participant MW as Next.js Middleware
    participant API as Fastify API
    participant Guard as Auth Guard
    participant DB as PostgreSQL

    Client->>MW: Request /dashboard
    MW->>MW: Check pulseops_access cookie
    MW-->>Client: No cookie? Redirect /login
    MW-->>Client: Has cookie? Forward

    Client->>API: GET /api/me (with cookies)
    API->>Guard: preHandler: authenticate()
    Guard->>Guard: Read pulseops_access cookie
    Guard->>Guard: JWT.verify(token)
    Guard->>DB: Find active member+user+org
    DB-->>Guard: Member data
    Guard->>Guard: Populate request.auth
    Guard-->>API: Continue

    API->>API: Return { auth: request.auth }
    API-->>Client: 200 OK with user data
```

### Token Lifecycle

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant DB

    Note over Client,DB: LOGIN
    Client->>API: POST /auth/login
    API->>DB: Verify credentials + member status
    API->>DB: Create Session (refreshTokenHash)
    API-->>Client: Set-Cookie: pulseops_access (JWT) + pulseops_refresh (random)
    
    Note over Client,DB: AUTHENTICATED REQUEST
    Client->>API: Request with pulseops_access cookie
    API->>API: JWT.verify (stateless)
    API->>DB: Verify member/user/org active
    API-->>Client: Response

    Note over Client,DB: TOKEN REFRESH
    Client->>API: POST /auth/refresh with pulseops_refresh cookie
    API->>DB: Lookup Session by refreshTokenHash
    API->>DB: Revoke old session
    API->>DB: Create new Session
    API-->>Client: Set-Cookie: new pulseops_access + new pulseops_refresh

    Note over Client,DB: LOGOUT
    Client->>API: POST /auth/logout with pulseops_refresh cookie
    API->>DB: Revoke session
    API-->>Client: Clear-Cookie: pulseops_access + pulseops_refresh
```
