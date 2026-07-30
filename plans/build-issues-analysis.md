# Build Issues Analysis

## 1. API Build (`npx nx build api`) — 4 TypeScript Errors

### Issue 1-3: `auth.guard.ts:27-29` — `Property '...' does not exist on type 'VerifyPayloadType'`

**File**: [`org/apps/api/src/app/services/auth.guard.ts`](org/apps/api/src/app/services/auth.guard.ts:27)

**Error**:
```
apps/api/src/app/services/auth.guard.ts:27:21
  Property 'memberId' does not exist on type 'VerifyPayloadType'.
apps/api/src/app/services/auth.guard.ts:28:25
  Property 'sub' does not exist on type 'VerifyPayloadType'.
apps/api/src/app/services/auth.guard.ts:29:33
  Property 'organizationId' does not exist on type 'VerifyPayloadType'.
```

**Root Cause**: [`app.jwt.verify(token)`](org/apps/api/src/app/services/auth.guard.ts:24) returns `VerifyPayloadType` from `@fastify/jwt` v10. The module augmentation in [`types/fastify.d.ts`](org/apps/api/src/app/types/fastify.d.ts:22) defines `FastifyJWT['payload']` with the custom fields (`sub`, `organizationId`, `memberId`, `role`, `email`), but in `@fastify/jwt` v10 the `verify()` return type (`VerifyPayloadType`) does not automatically inherit from the augmented `FastifyJWT['payload']`.

The `FastifyJWT` interface's `payload` is used by `@fastify/jwt` for `sign()` and `request.user` typing, but `verify()` returns a separate type (`VerifyPayloadType`) that needs explicit typing via a generic parameter.

**Fix**: Add a generic type parameter to the `verify()` call:
```typescript
const payload = await app.jwt.verify<FastifyJWT['payload']>(token);
// Or import FastifyJWT from '@fastify/jwt'
```

Or, alternatively, cast the result:
```typescript
const payload = await app.jwt.verify(token) as FastifyJWT['payload'];
```

---

### Issue 4: `auth.service.ts:723` — No overload matches `app.jwt.sign()` call

**File**: [`org/apps/api/src/app/services/auth.service.ts`](org/apps/api/src/app/services/auth.service.ts:722-732)

**Error**:
```
apps/api/src/app/services/auth.service.ts:723:7
  No overload matches this call.
    Overload 1 of 3, '(payload: { sub: string; ... }): string', gave the following error.
```

**Root Cause**: The [`sign()`](org/apps/api/src/app/services/auth.service.ts:722) call passes the `sub` field in the **second argument** (options), but the `@fastify/jwt` type definition expects `sub` to be part of the **first argument** (payload). The augmented `FastifyJWT['payload']` includes `sub` as a required field, so it cannot be in the options.

Current code:
```typescript
const accessToken = await app.jwt.sign(
  { organizationId, memberId, role, email },  // payload — missing sub
  { sub: input.userId, expiresIn: ... }        // options — sub not allowed here
);
```

**Fix**: Move `sub` into the payload (first argument):
```typescript
const accessToken = await app.jwt.sign(
  {
    sub: input.userId,
    organizationId: input.organizationId,
    memberId: input.memberId,
    role: input.role,
    email: input.email,
  },
  { expiresIn: env.ACCESS_TOKEN_TTL_SECONDS }
);
```

---

## 2. Web Build (`npx nx build web`) — 1 TypeScript Error

### Issue: `verify-email/page.tsx:37:13` — Not all code paths return a value

**File**: [`org/apps/web/app/verify-email/page.tsx`](org/apps/web/app/verify-email/page.tsx:37-44)

**Error**:
```
Type error: Not all code paths return a value.
./app/verify-email/page.tsx:37:13
```

**Root Cause**: The [`useEffect` callback](org/apps/web/app/verify-email/page.tsx:37) only returns a cleanup function when `verified` is `true`, but returns nothing when `verified` is `false`. The base tsconfig has [`noImplicitReturns: true`](org/tsconfig.base.json:12) which makes this a compile error.

Current code:
```typescript
useEffect(() => {
  if (verified) {
    const timer = setTimeout(() => {
      window.location.href = '/login';
    }, 3000);
    return () => clearTimeout(timer);  // only returns in one branch
  }
  // no return here when verified is false
}, [verified]);
```

**Fix**: Add an explicit return for the other branch, or use early return without cleanup:
```typescript
useEffect(() => {
  if (!verified) return;  // early return
  const timer = setTimeout(() => {
    window.location.href = '/login';
  }, 3000);
  return () => clearTimeout(timer);
}, [verified]);
```

Or restructure with an if/else:
```typescript
useEffect(() => {
  if (!verified) return undefined;
  const timer = setTimeout(() => {
    window.location.href = '/login';
  }, 3000);
  return () => clearTimeout(timer);
}, [verified]);
```

---

## Summary

| App | Error Count | Files Affected | Type |
|-----|------------|----------------|------|
| API | 3 | `auth.guard.ts:27-29` | `verify()` return type mismatch with `@fastify/jwt` v10 |
| API | 1 | `auth.service.ts:722` | `sub` field in wrong argument of `sign()` |
| Web | 1 | `verify-email/page.tsx:37` | Missing return in `useEffect` branch |

All 5 errors are **TypeScript type errors** — not runtime issues. The API has 4 TS errors in the auth flow (guard + service), and the web has 1 TS error in a page component. All have straightforward fixes.
