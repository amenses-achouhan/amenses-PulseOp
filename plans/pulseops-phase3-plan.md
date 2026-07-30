# Phase 3 — Frontend Page Completion Plan

> Prepared after deep analysis of all 9 pages in current state (post-Phase-2), Phase 2 infrastructure, and backend response shapes for relevant endpoints.

---

## 3.1 — Polish Signup Page

### Current State
- [`apps/web/app/signup/page.tsx`](org/apps/web/app/signup/page.tsx) — Works but basic.
- **Already has**: phone field (optional, `type="tel"`), loading state via `Button` component, error display via `ErrorAlert`, success message with dev email preview.
- **Missing**: Inline field validation (no email format check, no password rule feedback before submit), no success redirect (just shows a message — user must manually navigate to `/login`), fields use raw `<label>`+`<input>` instead of `FormField`/`Input`.

### Implementation Approach
1. Replace raw `<label>`+`<input>` with `FormField` + `Input` / `Select` from `lib/components.tsx` for consistent styling and built-in error display.
2. Add inline validation before submit:
   - Email format regex check
   - Password minimum length (8+) rule hint shown as field-level error
   - Workspace slug format (alphanumeric + hyphens)
3. On successful signup, redirect to `/login?signup=1` after a brief success message display (or immediately — decision pending).
4. Use `useRouter` for navigation (already imported in other pages).

### Backend Fields Consumed
- `result.email?.preview` — already consumed for dev mode

### Edge Cases
- **Validation errors from backend** (e.g., duplicate slug, duplicate email) — handled by catch block
- **Phone field optional** — already sent as `undefined` when empty
- **Success UX tradeoff**: Show success message + link to login, vs auto-redirect. The current approach (showing message + manual navigation) is intentional since the user needs to check their email first.

### Decision Needed
- Redirect to `/login` after success, or keep the current message-only approach? The user may not be able to sign in immediately (needs email verification). **Recommend**: Show success message with a "Go to sign in" link, no auto-redirect.

---

## 3.2 — Polish Login Page

### Current State
- [`apps/web/app/login/page.tsx`](org/apps/web/app/login/page.tsx) — Already solid.
- **Already has**: loading state via `Button`, error display via `ErrorAlert`, `PASSWORD_CHANGE_REQUIRED` redirect handling from BUGFIX-1, uses `useAuth().login()`.
- **Missing**: Does NOT handle the `?redirect=` query param from middleware. Currently always redirects to `/dashboard` on success. If middleware redirected them here with `?redirect=/members`, they should go back to `/members` after login.
- Fields use raw `<label>`+`<input>`.

### Implementation Approach
1. Add `?redirect=` param support: after successful login, navigate to `searchParams.get('redirect') ?? '/dashboard'`.
2. Replace raw `<label>`+`<input>` with `FormField` + `Input`.
3. Add basic email format validation before submit.

### Backend Fields Consumed
- Error codes: `PASSWORD_CHANGE_REQUIRED`, `VALIDATION_ERROR`, `NOT_FOUND`, `FORBIDDEN` — all handled via `ApiError` code.

### Edge Cases
- **`?redirect=/change-password`** — possible edge case. Should work fine since after login, user goes to that page directly.
- **`PASSWORD_CHANGE_REQUIRED` redirect** — already correctly redirects to `/change-password?reason=mustChangePassword`, but note: it **bypasses** the `?redirect=` param. After password change, user goes to `/login`, not their original destination. This matches the BUGFIX-1 behavior. Acceptable since the forced change is exceptional.

---

## 3.3 — Polish Dashboard Page

### Current State
- [`apps/web/app/dashboard/page.tsx`](org/apps/web/app/dashboard/page.tsx) — Basic but functional.
- **Already has**: `useAuth()` with `user`, `loading`, `logout`, redirect to login if unauthenticated, `LoadingSpinner`, role display, member count NOT shown.
- **Missing**: No role-aware content (only displays role as text), no member count, logout button is a raw `<button>` with inline styles instead of using `Button` component.

### Implementation Approach
1. Replace raw logout `<button>` with `Button` component using `variant: 'danger'` or inline danger styling.
2. Fetch member count by calling `GET /organizations/${orgId}/members` and checking array length, OR use a lighter `GET /organizations/${orgId}/members?_count=only` if the backend supports it (it doesn't currently). **Recommend**: Just fetch the full members list and use `.length` — the data is already used by the members page, and it's a small payload for MVP.
3. Role-aware content:
   - OWNER/ADMIN: Show "Manage members" link prominently, show full member count, show org settings link.
   - PROJECT_MANAGER/TECH_LEAD: Show member list, show team info.
   - DEVELOPER: Show basic dashboard with personal info.
4. Add `refetch` from `useAuth()` for on-demand session refresh.

### Backend Fields Consumed
- `user.role` — already used
- `GET /organizations/${orgId}/members` — already available

### Edge Cases
- **Loading state** — already handled
- **Session expires while on dashboard** — the `useEffect` redirect catches this on next render, but a periodic `refetch` could be added later
- **Member count for DEVELOPER role** — the backend now limits field visibility (BUGFIX-1 Issue 4). The count will still be returned correctly since the array length is accessible regardless of field filtering.

---

## 3.4 — Polish Invite-Accept Page

### Current State
- [`apps/web/app/invite/[token]/page.tsx`](org/apps/web/app/invite/[token]/page.tsx) — Functional but basic.
- **Already has**: Fetches invitation details on mount, shows details, form with temporaryPassword + newPassword, submit via `apiRequest`.
- **Missing**: No dedicated loading state while fetching invitation details (the `loading` state is only used for form submission), no error differentiation (expired vs invalid vs already accepted), success uses `window.location.href` instead of `useRouter`. Doesn't use the `name` field from the `getInvitation()` response (backend returns `name` but page only uses `email` and `organizationName`).

### Implementation Approach
1. Add a `fetching` state for the initial invitation details load — show `LoadingSpinner` while loading.
2. Show invitation details in a structured format: "You've been invited by {orgName}" with the invitee email and expiration date.
3. On successful completion, use `router.push('/dashboard')` instead of `window.location.href`.
4. Use the `name` field from [`getInvitation()`](org/apps/api/src/app/services/auth.service.ts:473) response to personalize: "Hi {name}, you've been invited..."
5. Handle error differentiation: show different messages for expired vs invalid vs already accepted tokens.

### Backend Fields Consumed
- `GET /invitations/:token` returns: `email`, `name`, `organizationName`, `expiresAt`, `mustChangePassword`
- Currently the page only uses `email`, `organizationName`, `expiresAt` from this response
- Need to add `name` to the response type in the fetch call

### Edge Cases
- **Expired invitation** — backend sets status to `EXPIRED` and throws `VALIDATION_ERROR` with message "Invitation has expired"
- **Already accepted/used invitation** — backend throws `VALIDATION_ERROR` with "Invitation is invalid"
- **Invitation for an already-signed-up user** — handled by backend, frontend just shows error
- **Token in URL params** — the page uses `params: Promise<{ token: string }>` with `.then()` — correct for Next.js App Router

---

## 3.5 — Polish Verify-Email Page

### Current State
- [`apps/web/app/verify-email/page.tsx`](org/apps/web/app/verify-email/page.tsx) — Already solid.
- **Already has**: Loading state while verifying (`LoadingSpinner`), success/error messages, auto-redirect to `/login` after 3 seconds on success, "Sign in now" link.
- **Missing**: Could use `useRouter` instead of `window.location.href` for the auto-redirect. Could show a more structured error state.

### Implementation Approach
1. Replace `window.location.href = '/login'` with `router.push('/login')` for the auto-redirect (better UX, no full page reload).
2. Add a dedicated "Verification failed" error state with clear messaging (expired token, already verified, invalid token).
3. Auto-redirect to `/dashboard` instead of `/login` if the user is already authenticated (check via `useAuth()`). This is a nice touch — if the user was already logged in when they clicked the email link, send them to dashboard.

### Backend Fields Consumed
- `POST /auth/verify-email` — returns 200 on success, throws on failure. No specific response body needed beyond status code.

### Edge Cases
- **Token missing from URL** — already handled: "Verification token is missing."
- **Token already used** — backend returns VALIDATION_ERROR
- **Token expired** — backend returns VALIDATION_ERROR
- **User already authenticated** — new behavior: redirect to dashboard

---

## 3.6 — Polish Forgot/Reset Password Pages

### Current State
- [`apps/web/app/forgot-password/page.tsx`](org/apps/web/app/forgot-password/page.tsx) — Works, basic. Has loading, error, message states. Uses `apiRequest` directly.
- [`apps/web/app/reset-password/page.tsx`](org/apps/web/app/reset-password/page.tsx) — Works, basic. Has loading, error, message states. Reads token from URL search params or form field.

**Both missing**: Inline validation (email format, password rules), structured field components.

### Implementation Approach

**Forgot Password:**
1. Replace raw `<label>`+`<input>` with `FormField` + `Input`.
2. Add email format validation before submit.
3. Keep the current "silent success" UX (shows "If an active account exists..." message) — this matches the backend's enumeration-prevention behavior.

**Reset Password:**
1. Replace raw `<label>`+`<input>` with `FormField` + `Input`.
2. Add password rule validation (min 8 chars, strength indicator optional for MVP).
3. Hide the "Token" field when token is present in URL (auto-detect from search params).
4. On success, redirect to `/login` after a brief message instead of just showing a message.

### Backend Fields Consumed
- `POST /auth/forgot-password` — returns `{ email?: { preview?: unknown } }` in dev mode
- `POST /auth/reset-password` — returns 200 on success, throws on failure

### Edge Cases
- **Enumeration prevention** — forgot-password always returns 200 even if org/user doesn't exist. The frontend shows the same message regardless. ✅ Already correct.
- **Reset token expired** — backend throws VALIDATION_ERROR
- **Reset token already used** — backend throws VALIDATION_ERROR
- **User not active** — backend throws FORBIDDEN

---

## 3.7 — Change Password Page

> **Note**: The user's spec says "Currently a placeholder — fully implement the form." However, reviewing the code at [`apps/web/app/change-password/page.tsx`](org/apps/web/app/change-password/page.tsx), this page is **already fully implemented** with all the described functionality.

### Current State (Already Complete)
The page already handles both cases described:

1. **Forced change** (`reason=mustChangePassword` query param):
   - Shows title "Change password (required)"
   - Shows notice "You must change your password before continuing."
   - Back link goes to `/login`
   - After successful change, redirects to `/login`
2. **Voluntary change** (normal flow):
   - Shows title "Change password"
   - Back link goes to `/dashboard`
   - After success, shows "Password changed successfully." message (stays on page)
3. **Auth guard**: redirects to `/login` if `!user` (after auth loads)
4. **Loading state**: shows loading while AuthProvider resolves
5. Uses `Suspense` wrapper for `useSearchParams()` compatibility
6. Uses `FormField`/`Input`? No — uses raw `<label>`+`<input>`, but that's cosmetic

### Implementation Approach
**Minimal changes needed:**
1. Replace raw `<label>`+`<input>` with `FormField` + `Input` for consistency.
2. Add inline new-password validation (min 8 chars, must match any backend rules).
3. The `authLoading` check shows a plain `<p>Loading...</p>` — could use `LoadingSpinner` for consistency.

### Backend Fields Consumed
- `POST /auth/change-password` — accepts `{ currentPassword, newPassword }`, returns 200 on success.
- Error codes: `VALIDATION_ERROR` (wrong current password), `NOT_FOUND`, `FORBIDDEN`

### Edge Cases
- **Not authenticated** — middleware redirects to login if no cookie. If cookie present but expired, AuthProvider sets `user = null`, page redirects to `/login`.
- **`reason=mustChangePassword` and no `user`** — the redirect to login will lose the reason param. Acceptable — forced change is scoped to the login flow.
- **Password rules mismatch** — frontend validates min 8 chars, backend also validates. If they differ, backend error surfaces via catch.

---

## 3.8 — Polish Members Page

### Current State
- [`apps/web/app/members/page.tsx`](org/apps/web/app/members/page.tsx) — Already uses `useAuth()` (post-Phase-2). Has members list, invite form, team selector, loading state for initial load.
- **Missing**: Invite form uses raw `<label>`+`<input>`, no inline field validation, could show the dev-mode email preview more nicely (currently shown as JSON string in the message), no "no members" empty state, no refresh-after-invite success feedback beyond re-fetching the list.

### Implementation Approach
1. Replace raw `<label>`+`<input>` with `FormField` + `Input` / `Select` for the invite form.
2. Add email format validation on the invite form.
3. Structure the success message: "Invitation sent to {email}" with the dev preview shown in a styled code block when present.
4. Add an empty state when `members.length === 0`: "No members yet. Invite your first team member above."
5. The 3-tier field visibility (BUGFIX-1 Issue 4) is already handled — `email?` and `status?` on the user object, with fallback `'—'` rendering. Confirm it works for DEVELOPER role (only `id` and `name` visible).
6. For the role selector, make it role-aware: if `user.role` is not OWNER or ADMIN, they shouldn't see this form at all (the backend already blocks non-OWNER/ADMIN from inviting). Hide the invite section for lower roles.

### Backend Fields Consumed
- `GET /organizations/:orgId/members` — returns `Member[]` with role-based field filtering
- `POST /organizations/:orgId/invitations` — returns `{ email?: { preview?: unknown } }`

### Edge Cases
- **DEVELOPER role viewing members page** — should see the members table but NOT the invite form (backend blocks invites for DEVELOPER). User's role comes from `useAuth().user.role`.
- **Empty team list** — already handled: teams section is hidden when `teams.length === 0`
- **Members list loading failure** — currently errors bubble up via the `loadMembers` catch. Should show error in the UI.
- **`user` is null** — authLoading and redirect guard handle this

---

## 3.9 — Polish Landing Page

### Current State
- [`apps/web/app/page.tsx`](org/apps/web/app/page.tsx) — Already uses `useAuth()` with conditional links.
- **Already has**: Auth-aware links (Dashboard/Members when authenticated, Sign up/Sign in when not), loading state.
- **Missing**: Hero section could be visually improved with better copy. Currently very minimal. No role-aware differentiation on the landing page (just shows the same links regardless of role).

### Implementation Approach
1. Improve the hero copy: More descriptive tagline about PulseOps, what the platform does.
2. Add a subtle feature summary (3 bullet points: workspace management, team collaboration, role-based access).
3. Auth-aware links already exist — but add a "Sign out" button when authenticated (currently only links to Dashboard and Members).
4. Keep the existing `loading` state with the loading spinner.

### Edge Cases
- **Loading flash** — already handled with the `loading` conditional
- **SSR** — page is `'use client'`, so no SSR issues

---

## Recommended Implementation Sequence

| Step | Item | Why This Order |
|---|---|---|
| 1 | **3.7 — Change Password** | Already ~95% complete. Simplest changes (replace raw labels with FormField). Quick win. |
| 2 | **3.5 — Verify Email** | Small, self-contained. Replace `window.location.href` with `router.push`, add auth-aware redirect. |
| 3 | **3.2 — Login** | Small changes: add `?redirect=` support, inline validation. No dependencies. |
| 4 | **3.6 — Forgot/Reset Password** | Medium effort, self-contained pair. |
| 5 | **3.1 — Signup** | Medium effort, adds redirect behavior and inline validation. |
| 6 | **3.4 — Invite Accept** | Medium effort. Requires understanding of backend response shape (already done). |
| 7 | **3.8 — Members** | Largest single page. Role-aware sections, empty states, validation. Depends on understanding BUGFIX-1 field visibility (already handled). |
| 8 | **3.3 — Dashboard** | Role-aware content, member count fetch. Depends on understanding the members endpoint. |
| 9 | **3.9 — Landing Page** | Polish-only. Can be done last or in parallel with anything. |

---

## Cross-Cutting Decisions

### 1. Use `FormField` + `Input` / `Select` consistently?
**Decision needed**: Currently 0 pages use these components (all pages use raw `<label>`+`<input>`). Adopting them across all 9 pages would mean touching every file. The components exist and work — they add consistent error display and styling. **Recommend**: Adopt them in all pages for consistency. It's a mechanical change in each file.

### 2. Redirect strategy after success actions

| Action | Current | Proposed |
|---|---|---|
| Login | `/dashboard` | `searchParams.get('redirect') ?? '/dashboard'` |
| Signup | message only | message + "Go to sign in" link |
| Verify email | `/login` after 3s | `/dashboard` if authenticated, else `/login` |
| Complete invitation | `window.location.href = '/dashboard'` | `router.push('/dashboard')` |
| Forgot password | message only | keep message only (enumeration prevention UX) |
| Reset password | message only | redirect to `/login` after success message |
| Change password (forced) | `/login` | keep `/login` |
| Change password (voluntary) | message on page | redirect to `/dashboard` |

### 3. Loading UI pattern
All pages use `loading` + `setLoading` state variables with try/finally. This is consistent and works well. No change needed.

### 4. Error display pattern
All pages use `ErrorAlert` component for errors. Consistent. No change needed.

### 5. Dev email preview display
Several pages (signup, forgot-password, members/invite, resend-invitation) receive `result.email?.preview` in dev mode. Current display is JSON.stringify in a message string. **Recommend**: Show preview in a styled `<pre>` block or a subtle "Dev mode: email preview" collapsible section.

---

## Dependency Diagram

```mermaid
flowchart TD
    subgraph Phase2["Phase 2 Infrastructure (Already Complete)"]
        Auth["useAuth() hook\nlib/auth.tsx"]
        Components["UI Components\nlib/components.tsx"]
        Middleware["Route Protection\nmiddleware.ts"]
        Api["API Client\nlib/api.ts"]
    end

    subgraph Phase3["Phase 3 — Pages"]
        direction TB
        Signup["3.1 Signup"]
        Login["3.2 Login"]
        Dashboard["3.3 Dashboard"]
        Invite["3.4 Invite Accept"]
        VerifyEmail["3.5 Verify Email"]
        ForgotReset["3.6 Forgot/Reset Password"]
        ChangePw["3.7 Change Password"]
        Members["3.8 Members"]
        Landing["3.9 Landing Page"]
    end

    subgraph Backend["Backend Endpoints"]
        AuthMe["GET /auth/me"]
        LoginEndpoint["POST /auth/login"]
        MembersEndpoint["GET /organizations/:id/members"]
        InvitationsEndpoint["GET /invitations/:token"]
        CompleteInviteEndpoint["POST /auth/complete-invitation"]
        VerifyEmailEndpoint["POST /auth/verify-email"]
        ForgotPwEndpoint["POST /auth/forgot-password"]
        ResetPwEndpoint["POST /auth/reset-password"]
        ChangePwEndpoint["POST /auth/change-password"]
    end

    Auth --> Signup
    Auth --> Login
    Auth --> Dashboard
    Auth --> VerifyEmail
    Auth --> ChangePw
    Auth --> Members
    Auth --> Landing
    Api --> Invite
    Api --> ForgotReset
    Components --> AllPages["All 9 Pages"]
    Middleware --> ProtectedPages["/dashboard, /members, /change-password"]

    AuthMe --> Auth
    LoginEndpoint --> Login
    MembersEndpoint --> Dashboard
    MembersEndpoint --> Members
    InvitationsEndpoint --> Invite
    CompleteInviteEndpoint --> Invite
    VerifyEmailEndpoint --> VerifyEmail
    ForgotPwEndpoint --> ForgotReset
    ResetPwEndpoint --> ForgotReset
    ChangePwEndpoint --> ChangePw
```

---

## Summary

| Item | Current Completeness | Estimated Effort | Priority |
|---|---|---|---|
| 3.1 Signup | 70% (missing validation, redirect) | Medium | Lower |
| 3.2 Login | 80% (missing ?redirect= support) | Small | Medium |
| 3.3 Dashboard | 50% (missing role-aware content, member count) | Medium | Lower |
| 3.4 Invite Accept | 60% (missing loading/error states, router) | Small | Medium |
| 3.5 Verify Email | 75% (minor polish, auth-aware redirect) | Small | Low |
| 3.6 Forgot/Reset Pw | 65% (missing validation, redirect) | Medium | Medium |
| **3.7 Change Password** | **95% (already complete)** | **Trivial** | **First** |
| 3.8 Members | 70% (missing inline validation, role-aware form) | Medium | Medium |
| 3.9 Landing Page | 70% (minor copy improvements) | Small | Low |

**Total estimated scope**: ~100-150 lines of changes across 9 files, mostly replacing raw `<label>`+`<input>` with `FormField`+`Input`/`Select` and adding small UX improvements.
