# Phase 2 — Frontend Infrastructure Plan

> **Prepared after deep analysis of all files in `apps/web/`** — every page, `lib/`, middleware, layout, and styling.
>
> **Status**: 3 of 4 items are already fully implemented. This plan documents what exists, confirms what needs no changes, and scopes the work to only remaining gaps.

---

## Item 1 — TanStack Query Provider

### Current State
Already **fully implemented** in two files:

| File | What it provides | Status |
|---|---|---|
| [`apps/web/app/lib/providers.tsx`](org/apps/web/app/lib/providers.tsx:1) | `QueryClientProvider` wrapping `AuthProvider` | ✅ Complete |
| [`apps/web/app/layout.tsx`](org/apps/web/app/layout.tsx:1) | Wraps all children with `<Providers>` | ✅ Complete |

Current `QueryClient` defaults:
```typescript
new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000, // 30s
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})
```

This matches the user's requirements exactly (`retry: 1`, `refetchOnWindowFocus: false`). No staleTime was explicitly requested but 30s is sensible.

### Changes Needed
**None.** This item is already complete and working. No files to modify.

---

## Item 2 — AuthProvider + useAuth Hook

### Current State
Already **mostly implemented** in [`apps/web/app/lib/auth.tsx`](org/apps/web/app/lib/auth.tsx:1).

**What exists today:**
- `AuthUser` type with `userId`, `organizationId`, `memberId`, `role`, `email`
- `AuthContext` with `user`, `loading`, `login`, `logout`, `refresh`
- On mount: calls `GET /auth/me` via `refresh()`, sets `loading = false` when done
- Catches errors in `/auth/me` → sets `user = null`
- `login()` calls API then calls `refresh()` to re-fetch user
- `logout()` calls API then sets `user = null`

**Ad-hoc auth state on each page:**

| Page | Uses `useAuth()`? | Details |
|---|---|---|
| [`app/page.tsx`](org/apps/web/app/page.tsx:1) | ✅ Yes | Uses `user`, `loading` for conditional nav links |
| [`app/login/page.tsx`](org/apps/web/app/login/page.tsx:1) | ✅ Yes | Uses `login()` |
| [`app/signup/page.tsx`](org/apps/web/app/signup/page.tsx:1) | ✅ N/A (pre-auth) | Direct `apiRequest` — correct |
| [`app/dashboard/page.tsx`](org/apps/web/app/dashboard/page.tsx:1) | ✅ Yes | Uses `user`, `loading`, `logout()` — redirects to `/login` if unauthenticated |
| [`app/members/page.tsx`](org/apps/web/app/members/page.tsx:1) | ❌ **No** | Uses ad-hoc `apiRequest('/auth/me')` directly instead of `useAuth()` |
| [`app/change-password/page.tsx`](org/apps/web/app/change-password/page.tsx:1) | ✅ Yes | Uses `user`, `loading` |
| [`app/invite/[token]/page.tsx`](org/apps/web/app/invite/[token]/page.tsx:1) | ✅ N/A (pre-auth) | Direct `apiRequest` — correct |
| [`app/verify-email/page.tsx`](org/apps/web/app/verify-email/page.tsx:1) | ✅ N/A (pre-auth) | Direct `apiRequest` — correct |
| [`app/forgot-password/page.tsx`](org/apps/web/app/forgot-password/page.tsx:1) | ✅ N/A (pre-auth) | Direct `apiRequest` — correct |
| [`app/reset-password/page.tsx`](org/apps/web/app/reset-password/page.tsx:1) | ✅ N/A (pre-auth) | Direct `apiRequest` — correct |

### Gaps to Fix

1. **Expose `refetch` as an alias for `refresh`** — The user's spec asks for `{ user, loading, login, logout, refetch }`. Currently `refresh` exists but `refetch` doesn't. Simple addition.

2. **`members/page.tsx` still fetches `/auth/me` inline** — Line 32-35 (inside `loadMembers`) and the `useEffect` at line 46-59 both use ad-hoc `apiRequest`. This data should come from `useAuth()` instead. The member list fetch and the auth-fetch are conflated.

### Changes Needed

**File: [`apps/web/app/lib/auth.tsx`](org/apps/web/app/lib/auth.tsx)**
- Add `refetch: () => Promise<void>` to `AuthContextType` — aliased to `refresh`
- This is a 2-line change: add to type, add to context value

**File: [`apps/web/app/members/page.tsx`](org/apps/web/app/members/page.tsx)**
- Remove the ad-hoc `apiRequest('/auth/me')` call from `loadMembers()` and the `useEffect`
- Import and use `useAuth()` to get `user` (for `organizationId`)
- The organization ID is available from `user.organizationId` which comes from the AuthProvider
- Keep `loadMembers()` but have it accept `orgId` as a parameter instead of fetching it

---

## Item 3 — Next.js Middleware

### Current State
Already **fully implemented** in [`apps/web/middleware.ts`](org/apps/web/middleware.ts:1).

```typescript
const protectedPaths = ['/dashboard', '/members', '/change-password'];
const authPaths = ['/login', '/signup'];

export function middleware(request: NextRequest) {
  const token = request.cookies.get('pulseops_access')?.value;

  // Protected route + no token → redirect to login with ?redirect=
  if (isProtected && !token) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Auth route + has token → redirect to dashboard
  if (isAuth && token) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/members/:path*', '/change-password/:path*', '/login', '/signup'],
};
```

**Cookie name**: `pulseops_access` — matches the backend cookie name set by `AuthService.issueAuthCookies()`.

### Changes Needed
**None.** This item is already complete and working. No files to modify.

---

## Item 4 — Reusable UI Components

### Current State
Already **fully implemented** in [`apps/web/app/lib/components.tsx`](org/apps/web/app/lib/components.tsx:1).

| Component | Exists? | Used by |
|---|---|---|
| `LoadingSpinner` | ✅ Yes | `dashboard`, `verify-email` |
| `ErrorAlert` | ✅ Yes | `login`, `signup`, `members`, `invite`, `forgot-password`, `reset-password`, `change-password` |
| `FormField` | ✅ Yes | Not currently used by any page (available but pages use raw `<label>`) |
| `Input` | ✅ Yes | Not currently used by any page |
| `Select` | ✅ Yes | Not currently used by any page |
| `Button` | ✅ Yes | `login`, `signup`, `members`, `invite`, `forgot-password`, `reset-password`, `change-password` |

**Styling approach**: Inline styles via React `style` objects + CSS variables from `global.css` (`var(--color-border, ...)`, `var(--color-primary, ...)`). Pages use CSS modules (`page.module.css`). No Tailwind CSS is used.

The user's spec mentions `lib/components/` directory. Currently all components are in a single `lib/components.tsx` file. **Recommendation**: Keep the single file approach — the components are small, tightly coupled, and splitting into individual files adds import overhead without benefit. The user may have a different opinion.

### Gaps
**None functional.** The only potential improvement is:
- Migrate pages from raw `<label> + <input>` to `FormField` + `Input` / `Select` components for consistency
- But this is optional polish, not a gap

### Changes Needed
**None required.** All components exist and are production-ready. The `FormField`, `Input`, and `Select` components are available for adoption but no page currently uses them.

---

## Recommended Implementation Sequence

| Step | Item | Why This Order |
|---|---|---|
| 1 | **Item 2 — AuthProvider gap fixes** | Only item with actual code changes. Fix `members/page.tsx` to use `useAuth()` and add `refetch` alias. No dependencies on other items. |
| 2 | **Item 4 — UI components** | Only if user wants to adopt `FormField`/`Input`/`Select` in pages. Pure refactor, no dependencies. |
| — | Items 1 & 3 | **Skipped** — already fully implemented. |

---

## Pages Requiring Changes — Summary

| Page | What Changes | Why |
|---|---|---|
| [`apps/web/app/lib/auth.tsx`](org/apps/web/app/lib/auth.tsx) | Add `refetch` to `AuthContextType`, alias to `refresh` | User spec requires `refetch` in the returned object |
| [`apps/web/app/members/page.tsx`](org/apps/web/app/members/page.tsx) | Remove ad-hoc `apiRequest('/auth/me')`; use `useAuth()` to get `organizationId` | Consolidate auth state — remove duplicated fetch logic |
| All other pages | **No changes** | Already use `useAuth()` or are pre-auth pages where it's correct to use `apiRequest` directly |

---

## Edge Cases & Decisions

### Edge Cases

| Edge Case | How It's Handled Today | Notes |
|---|---|---|
| **Loading flash before auth resolves** | `AuthProvider` starts with `loading = true`, sets to `false` after `/auth/me` completes. Pages check `loading` before rendering. | ✅ Handled |
| **Cookie present but token expired** | Middleware sees cookie and allows access. AuthProvider's `/auth/me` call fails (401), sets `user = null`. Dashboard's `useEffect` sees `!loading && !user` and redirects to `/login`. | ✅ Handled — the middleware gives the benefit of the doubt to the cookie to avoid flash-of-login-page on first paint. The actual auth state is validated client-side. |
| **SSR vs Client-side** | All pages using auth are `'use client'` components. Middleware runs at edge. AuthProvider is in a client component (`Providers`). | ✅ No SSR issues. The middleware check is cookie-only, no JWT decode needed. |
| **Invitation / verify-email pages after login** | These pages use direct `apiRequest` which includes credentials. If user is already logged in, cookies are sent. | ✅ Correct — these pages should work regardless of auth state. |

### Decisions Needed

1. **`lib/components/` directory vs single file?**  
   Current: single `lib/components.tsx`. User spec mentions `lib/components/`. The components are small (~175 lines total for 6 components). Splitting adds import ceremony. **Recommend keeping the single file.** If user disagrees, this is a pure mechanical extraction.

2. **Should middleware also handle the root `"/"` route?**  
   Current: No. Root `"/"` shows the landing page with conditional links based on `useAuth()`. This is intentional — the landing page is public. **Recommend keeping as-is.**

3. **Adopt `FormField` + `Input` / `Select` in pages?**  
   Currently 7 pages use raw `<label>` + `<input>` patterns. The `FormField`, `Input`, and `Select` components exist but aren't used anywhere. This is optional. **Recommend deferring** to a later polish pass to keep Phase 2 scope minimal.

---

## Dependency Diagram

```mermaid
flowchart TD
    subgraph Already_Implemented["✅ Already Implemented — No Changes Needed"]
        QueryClient["Item 1: TanStack Query\nlib/providers.tsx\nlayout.tsx"]
        Middleware["Item 3: Route Protection\nmiddleware.ts"]
        Components["Item 4: UI Components\nlib/components.tsx"]
    end

    subgraph Needs_Changes["🔧 Changes Needed"]
        AuthProvider["Item 2: AuthProvider\nlib/auth.tsx\nAdd refetch alias"]
        MembersPage["members/page.tsx\nUse useAuth() instead of\ninline /auth/me fetch"]
    end

    layout --> QueryClient
    QueryClient --> AuthProvider
    AuthProvider --> MembersPage
    AuthProvider --> DashboardPage["dashboard/page.tsx\nAlready uses useAuth ✅"]
    AuthProvider --> HomePage["page.tsx\nAlready uses useAuth ✅"]
    AuthProvider --> LoginPage["login/page.tsx\nAlready uses useAuth ✅"]
    AuthProvider --> ChangePwPage["change-password/page.tsx\nAlready uses useAuth ✅"]
```

---

## Summary

- **Items 1 (TanStack Query) and 3 (Middleware):** Already 100% complete. Skip.
- **Item 4 (UI Components):** All exist in `lib/components.tsx`. Optional polish to adopt them in pages.
- **Item 2 (AuthProvider):** One gap to fix in `lib/auth.tsx` (add `refetch` alias) + one page to refactor (`members/page.tsx` — stop fetching `/auth/me` inline, use `useAuth()` instead).

**Total implementation scope**: ~15-20 lines of actual code changes in 2 files.
