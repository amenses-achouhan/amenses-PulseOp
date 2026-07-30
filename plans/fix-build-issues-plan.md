# Plan: Fix Build Issues

## Overview

Fix 5 TypeScript errors across 3 files to make both API and Web apps build successfully. No runtime behavior changes.

---

## Fix 1: `auth.guard.ts` — Add generic type to `app.jwt.verify()`

**File**: [`org/apps/api/src/app/services/auth.guard.ts`](org/apps/api/src/app/services/auth.guard.ts)

**Error**: 3 errors at lines 27-29 — `Property 'memberId'/'sub'/'organizationId' does not exist on type 'VerifyPayloadType'`

**Root Cause**: `app.jwt.verify(token)` returns `VerifyPayloadType` which doesn't inherit the augmented `FastifyJWT['payload']` custom fields.

### Step 1.1: Add import for `FastifyJWT`

Insert after line 2:

```typescript
import type { FastifyJWT } from '@fastify/jwt';
```

Current lines 1-3:
```typescript
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { RoleName } from '@prisma/client';
import { authCookieNames } from '../config/env';
```

Becomes:
```typescript
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { RoleName } from '@prisma/client';
import type { FastifyJWT } from '@fastify/jwt';
import { authCookieNames } from '../config/env';
```

### Step 1.2: Add generic type parameter to `verify()`

Line 24:

```typescript
const payload = await app.jwt.verify(token);
```

Change to:

```typescript
const payload = await app.jwt.verify<FastifyJWT['payload']>(token);
```

---

## Fix 2: `auth.service.ts` — Move `sub` into `sign()` payload

**File**: [`org/apps/api/src/app/services/auth.service.ts`](org/apps/api/src/app/services/auth.service.ts)

**Error**: Line 722 — `No overload matches this call`. `sub` is in options (2nd arg) but `FastifyJWT['payload']` expects `sub` in payload (1st arg).

### Step 2.1: Restructure `sign()` call

Current lines 722-733:

```typescript
const accessToken = await app.jwt.sign(
  {
    organizationId: input.organizationId,
    memberId: input.memberId,
    role: input.role,
    email: input.email,
  },
  {
    sub: input.userId,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  }
);
```

Change to:

```typescript
const accessToken = await app.jwt.sign(
  {
    sub: input.userId,
    organizationId: input.organizationId,
    memberId: input.memberId,
    role: input.role,
    email: input.email,
  },
  {
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  }
);
```

---

## Fix 3: `verify-email/page.tsx` — Add missing return in `useEffect` branch

**File**: [`org/apps/web/app/verify-email/page.tsx`](org/apps/web/app/verify-email/page.tsx)

**Error**: Line 37 — `Not all code paths return a value`. The `useEffect` callback only returns a cleanup function when `verified` is `true`.

### Step 3.1: Add early return

Current lines 37-44:

```typescript
useEffect(() => {
  if (verified) {
    const timer = setTimeout(() => {
      window.location.href = '/login';
    }, 3000);
    return () => clearTimeout(timer);
  }
}, [verified]);
```

Change to:

```typescript
useEffect(() => {
  if (!verified) return;
  const timer = setTimeout(() => {
    window.location.href = '/login';
  }, 3000);
  return () => clearTimeout(timer);
}, [verified]);
```

---

## Verification

After applying all fixes:

```bash
# 1. Build API
cd /home/amenses/Desktop/office-project/amenses-PulseOp/org
npx nx build api

# 2. Build Web
npx nx build web
```

Both should complete with **0 errors**.

---

## Summary of Changes

| File | Changes | Lines Affected |
|------|---------|---------------|
| `auth.guard.ts` | Add import + generic type param | 3 (import), 24 (verify call) |
| `auth.service.ts` | Move `sub` into payload | 722-733 (sign call) |
| `verify-email/page.tsx` | Add early return | 37-44 (useEffect) |
