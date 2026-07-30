# BUGFIX-1: Auth/Invite Correctness Fixes

> **Status**: Planning Pass (NO CODE YET)
> **Scope**: 5 auth/invite correctness issues in the backend API
> **Dependencies**: Build fixes (already applied) must be in place before these changes

---

## Suggested Implementation Sequence

```
Issue 3 ──→ Issue 2 ──→ Issue 1 ──→ Issue 4 ──→ Issue 5
(deleteTeam)  (Default team)  (mustChange  (member  (email
                               Password)    fields)   delivery)
```

**Rationale**: 
- Issue 3 and 2 are independent data-integrity fixes with minimal schema impact.
- Issue 1 has a frontend dependency and extends Issue 2's team logic slightly.
- Issue 4 is purely a query change with no schema impact — straightforward.
- Issue 5 is a refactor of the email service with broader API-contract impact — save for last.

---

## Issue 1 — MustChangePassword not enforced at login

### Root Cause

In [`auth.service.ts:195-262`](org/apps/api/src/app/services/auth.service.ts:195), the `login()` method performs 6 checks in order:

1. Organization exists and is `ACTIVE`
2. User exists
3. Membership is `ACTIVE`
4. User status is `ACTIVE`
5. Email is verified (`emailVerifiedAt` is not null)
6. Password is correct

**It never checks `user.mustChangePassword`.**

The `User.mustChangePassword` field is set to `true` by [`createInvitation()`](org/apps/api/src/app/services/auth.service.ts:368) when creating an invited user. It is reset to `false` by [`completeInvitation()`](org/apps/api/src/app/services/auth.service.ts:494) when the invited user sets their own password.

**Vulnerability scenarios:**
- An invited user who completes the invitation flow but whose `mustChangePassword` was NOT reset to `false` (due to a bug, partial DB update, or future admin "force password change" feature) could log in without being prompted to change their password.
- Any user whose `mustChangePassword` is `true` for any reason can log in freely.

### Fix Approach — Backend

**File**: [`org/apps/api/src/app/services/auth.service.ts`](org/apps/api/src/app/services/auth.service.ts:195)
**Function**: `login()`

Add a `mustChangePassword` check after the existing checks and before `issueAuthCookies()`.

```typescript
// After password check (line 242), add:
if (user.mustChangePassword) {
  throw new AppError(
    'FORBIDDEN',
    'You must change your password before logging in'
  );
}
```

**Decision point**: Should this error be a separate error code (e.g., `PASSWORD_CHANGE_REQUIRED`) that the frontend can specifically detect? Options:
- **Option A**: Throw `AppError('FORBIDDEN', ...)` — frontend must parse the message string (fragile).
- **Option B**: Throw a new `AppError('PASSWORD_CHANGE_REQUIRED', ...)` — frontend can check the error code cleanly. Requires adding `PASSWORD_CHANGE_REQUIRED` to the error handling in [`errors.ts`](org/apps/api/src/app/utils/errors.ts:1).
- **Option C**: Still issue auth cookies (so user is authenticated) but include `mustChangePassword: true` in the response, and let the frontend force a redirect. **Not recommended** — violates the principle of least privilege.

**Recommendation**: Option B — new error code `PASSWORD_CHANGE_REQUIRED`.

### Fix Approach — Frontend

**File**: [`org/apps/web/app/login/page.tsx`](org/apps/web/app/login/page.tsx:16)
**Function**: `submit()`

- After catching the API error in the login form, check if the error code matches `PASSWORD_CHANGE_REQUIRED`.
- If so, redirect the user to `/change-password` with a query parameter like `?reason=mustChangePassword`.
- Alternatively, show an inline message "You must change your password before proceeding" with a link to `/change-password`.

**File**: [`org/apps/web/app/change-password/page.tsx`](org/apps/web/app/change-password/page.tsx:18)
**Function**: `submit()`

- Add logic to detect the `?reason=mustChangePassword` query parameter on the change-password page.
- If present, after successful password change, redirect to `/login` instead of `/dashboard` (since the user wasn't fully logged in).

### Schema/Migration Changes

**None.** The `mustChangePassword` field already exists on the `User` model.

### API Contract Changes

- `POST /auth/login` now returns `403` with `{ error: 'PASSWORD_CHANGE_REQUIRED' }` (or similar) when the user must change their password, instead of succeeding with auth cookies.
- The response status code should be discussed — `403` is standard for "forbidden", but `409 Conflict` or a custom `4xx` could also be argued.

### Edge Cases

1. **User with `mustChangePassword: true` calls `/auth/refresh`**: The `refresh()` method in `auth.service.ts` also doesn't check `mustChangePassword`. If we force password change at login, the user shouldn't be able to refresh their session either. **Recommendation**: Add the same check in `refresh()`.
2. **`authenticate()` guard in `auth.guard.ts`**: The global auth guard checks `member.status === 'ACTIVE'` and `user.status === 'ACTIVE'` but not `mustChangePassword`. If we want to block all API access until password is changed, we'd need to add the check there. **This is a larger decision** — for now, scoping to `login()` and `refresh()` only is safer.
3. **Forgot/reset password flow**: Should resetting password also clear `mustChangePassword`? Currently `resetPassword()` does NOT clear it (`mustChangePassword` is not in the update). **Recommendation**: Add `mustChangePassword: false` to the `resetPassword()` user update.

### What I'm Unsure About / Needs Decision

1. **Error code**: Should we use `PASSWORD_CHANGE_REQUIRED` as a custom error string, or keep it as `FORBIDDEN`? Custom string is cleaner for frontend detection.
2. **Scope**: Should the check be in `login()` only, or also in `authenticate()` guard (blocking ALL routes)?
3. **Response status**: `403` or `409`?

---

## Issue 2 — "Default" team fallback is fragile

### Root Cause

In [`auth.service.ts:352-358`](org/apps/api/src/app/services/auth.service.ts:352), the `createInvitation()` method has this fallback logic:

```typescript
input.teamId
  ? tx.team.findFirst({
      where: { id: input.teamId, organizationId: input.organizationId },
    })
  : tx.team.findFirst({
      where: { organizationId: input.organizationId, name: 'Default' },
    }),
```

**Problems:**

1. **Silent null**: If the `Default` team was renamed or deleted, `findFirst` returns `null` and the member is created without a `teamId`.
2. **No error feedback**: The caller gets no indication that the fallback failed — the member simply has no team assignment.
3. **Hardcoded string**: The name `'Default'` is a magic string with no constant or validation.

**Note**: The `Default` team IS created during `signupWorkspace()` ([`auth.service.ts:95-100`](org/apps/api/src/app/services/auth.service.ts:95)), so it exists initially. The fragility comes from subsequent deletion or renaming.

### Fix Approach

Two complementary fixes:

#### Fix A — Guard the fallback (minimal, safe)

Instead of silently accepting `null` from the fallback `findFirst`, throw a clear error if the team lookup fails:

```typescript
input.teamId
  ? tx.team.findUnique({
      where: { id: input.teamId },
    })
  : tx.team.findFirst({
      where: { organizationId: input.organizationId, name: 'Default' },
    }),

// Add after Promise.all:
if (!team) {
  throw new AppError(
    'VALIDATION_ERROR',
    input.teamId
      ? 'Specified team not found'
      : 'Default team not found — contact your administrator'
  );
}
```

#### Fix B — Prevent Default team deletion (defense-in-depth)

In [`team.service.ts`](org/apps/api/src/app/services/team.service.ts:62), `deleteTeam()` should check if the team being deleted is the "Default" team for the organization, and reject the deletion. **OR**, we can handle this via Issue 3 (member protection) — if the Default team has members, deletion is rejected anyway.

### Schema/Migration Changes

**None** required for Fix A. If we want Fix B (prevent Default team deletion), no schema changes needed either — it's a service-level check.

### API Contract Changes

- `POST /organizations/:id/invitations` now returns `400` with `{ error: 'Default team not found' }` when the Default team doesn't exist and no `teamId` is provided (instead of succeeding with a teamless member).
- This is a **breaking change** if any code path relies on the old behavior (no current path does).

### Edge Cases

1. **Org created before Default team seeding existed**: Legacy orgs may not have a Default team. This case currently fails silently (member gets no team). The fix would surface this as an error, which is **correct** — it forces the admin to either create a Default team or specify a `teamId`.
2. **No teams exist at all in the org**: Same as above — the error is surfaced.
3. **`findFirst` vs `findUnique`**: For the `teamId` case, use `findUnique` (by primary key) instead of `findFirst` — it's more precise.

### What I'm Unsure About / Needs Decision

1. Should we only do Fix A (guard the fallback), or also Fix B (prevent Default team deletion)?
2. Should we extract `'Default'` into a constant in a shared config file?

---

## Issue 3 — deleteTeam() has no protection against deleting team with members

### Root Cause

In [`team.service.ts:62-74`](org/apps/api/src/app/services/team.service.ts:62), `deleteTeam()` does:

```typescript
async deleteTeam(id: string, organizationId: string) {
  const team = await this.prisma.team.findUnique({ where: { id } });
  if (!team || team.organizationId !== organizationId) {
    throw new AppError('NOT_FOUND', 'Team not found');
  }
  await this.prisma.team.delete({ where: { id } });
  return { deleted: true };
}
```

There is **no check** for existing members on the team. Because `OrganizationMember.teamId` is **nullable** (not required), deleting a team that has members assigned will set their `teamId` to `null` via the database's `SET NULL` behavior (since the `Team` ↔ `OrganizationMember` relation in [`schema.prisma:122`](org/prisma/schema.prisma:122) has no explicit `onDelete` cascade; Prisma defaults to `NoAction`/`Restrict` for required relations, but since `teamId` is optional (`String?`), Prisma will set it to null).

Actually, let me recheck — Prisma with PostgreSQL: for optional relations (`teamId String?`), the default `onDelete` behavior is `SetNull` at the database level. So deleting a team WILL set `teamId = NULL` on all its members. This means:
- Members silently lose their team assignment
- No error is raised
- No audit trail

### Fix Approach

**File**: [`org/apps/api/src/app/services/team.service.ts`](org/apps/api/src/app/services/team.service.ts:62)
**Function**: `deleteTeam()`

Add a member count check before deletion:

```typescript
async deleteTeam(id: string, organizationId: string) {
  const team = await this.prisma.team.findUnique({
    where: { id },
    include: { _count: { select: { members: true } } },
  });

  if (!team || team.organizationId !== organizationId) {
    throw new AppError('NOT_FOUND', 'Team not found');
  }

  if (team._count.members > 0) {
    throw new AppError(
      'CONFLICT',
      `Cannot delete team '${team.name}' — it has ${team._count.members} active member(s). Reassign or remove them first.`
    );
  }

  await this.prisma.team.delete({ where: { id } });
  return { deleted: true };
}
```

### Schema/Migration Changes

**None.** The `_count` relation is a Prisma-level computed field, no DB migration needed.

### API Contract Changes

- `DELETE /teams/:id` (or whatever route maps to `deleteTeam()`) now returns `409 Conflict` with `{ error: 'Cannot delete team ...' }` when the team has members, instead of succeeding with `{ deleted: true }`.

### Edge Cases

1. **Race condition**: Member added between the check and delete. Mitigation: wrap in a `$transaction` with serializable isolation if needed. For MVP, a single check before delete is acceptable — the concurrent window is very small.
2. **Deleted/INVITED members**: The `_count.members` includes ALL members regardless of status. Should we only count `ACTIVE` members? **Recommendation**: Include all members (`INVITED` members are still assigned to the team). If the admin wants to delete the team, they should first handle all members.
3. **Default team protection**: If Issue 2's Fix B is also implemented, the Default team deletion would be blocked at a higher level anyway.

### What I'm Unsure About / Needs Decision

1. Should `deleteTeam()` also be wrapped in a `$transaction` for atomicity?
2. Should we only block deletion for `ACTIVE` members, or all members regardless of status?

---

## Issue 4 — GET /organizations/:id/members returns full details to any active member

### Root Cause

In [`organizations.ts:33-59`](org/apps/api/src/app/routes/organizations.ts:33), the `GET /organizations/:id/members` endpoint:

```typescript
app.get(
  '/organizations/:id/members',
  { preHandler: (request, reply) => authenticate(app, request, reply) },
  async (request, reply) => {
    const params = organizationParamsSchema.parse(request.params);
    if (!request.auth || request.auth.organizationId !== params.id) {
      return reply.code(403).send({ error: 'Organization access denied' });
    }

    return app.prisma.organizationMember.findMany({
      where: { organizationId: params.id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
            mustChangePassword: true,
          },
        },
        role: true,
        team: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
);
```

**Problems:**
1. **No role-based field filtering**: Any authenticated member of the org (even a DEVELOPER) gets `user.email`, `user.status`, `user.mustChangePassword` for all other members.
2. **Full role and team objects**: `include: { role: true }` returns all role fields (including the role `id`). `include: { team: true }` returns all team fields.
3. **No role hierarchy check**: The endpoint only verifies the requester belongs to the same org — it doesn't restrict by the requester's own role.

**What a DEVELOPER should see**: Basic name and role info. They shouldn't see email, status, or mustChangePassword of other members.
**What an ADMIN/OWNER should see**: Full details of all members.
**What a PROJECT_MANAGER/TECH_LEAD should see**: Somewhere in between — needs discussion.

### Fix Approach

**File**: [`org/apps/api/src/app/routes/organizations.ts`](org/apps/api/src/app/routes/organizations.ts:33)

Add a role-based field projection. The requesting user's role is available in `request.auth.role`.

```typescript
// After org access check, determine field visibility by role
const isOwnerOrAdmin = ['OWNER', 'ADMIN'].includes(request.auth.role);

return app.prisma.organizationMember.findMany({
  where: { organizationId: params.id },
  include: {
    user: {
      select: isOwnerOrAdmin
        ? { id: true, name: true, email: true, status: true, mustChangePassword: true }
        : { id: true, name: true },
    },
    role: {
      select: { id: true, name: true }, // Role name is sufficient
    },
    team: {
      select: { id: true, name: true }, // Team name is sufficient
    },
  },
  orderBy: { createdAt: 'desc' },
});
```

### Schema/Migration Changes

**None.** This is purely a query-level change.

### API Contract Changes

- `GET /organizations/:id/members` now returns **reduced fields** for non-OWNER/ADMIN roles:
  - `user`: only `{ id, name }` (previously included `email`, `status`, `mustChangePassword`)
  - `role`: only `{ id, name }` (previously all fields)
  - `team`: only `{ id, name }` (previously all fields)
- This is a **breaking change** if the frontend or any consumer relies on the full fields for non-admin roles.

### Edge Cases

1. **OWNER vs ADMIN distinction**: Should ADMINs see `email`/`status`/`mustChangePassword`? Most likely yes. The plan above includes ADMIN in the privileged group. If ADMIN should NOT see certain fields (e.g., `mustChangePassword`), we can have a 3-tier access.
2. **Frontend impact**: The members page at [`members/page.tsx`](org/apps/web/app/members/page.tsx:23) renders member data. If non-admin users are now missing `email` and `status` fields, the frontend must handle this gracefully (show "-" or "Restricted" for those fields).
3. **Paginated endpoint?**: The endpoint currently has no pagination. If the org has many members, returning all at once is a performance issue. Out of scope for this bugfix but worth noting.

### What I'm Unsure About / Needs Decision

1. **Role tiers**: Which roles get full visibility vs limited visibility? Proposed:
   - **OWNER/ADMIN**: Full (id, name, email, status, mustChangePassword)
   - **PROJECT_MANAGER/TECH_LEAD**: Medium (id, name, email — but NOT status/mustChangePassword)
   - **DEVELOPER**: Limited (id, name only)
2. **Frontend adaptation**: Is it acceptable for DEVELOPERs to see a restricted members page? Or should DEVELOPERs not be able to access the members page at all?

---

## Issue 5 — Email delivery is best-effort

### Root Cause

The [`EmailService.send()`](org/apps/api/src/app/services/email.service.ts:56) private method makes a direct call to `this.resend.emails.send()` without any error handling:

```typescript
private async send(input: { ... }): Promise<EmailResult> {
  if (!this.resend) {
    return { delivered: false, preview: input.preview };  // Preview mode
  }
  await this.resend.emails.send({ ... });  // THROWS on failure
  return { delivered: true };
}
```

**Problems:**

1. **Unhandled exceptions**: If the Resend API call throws (network error, rate limit, invalid API key), the exception propagates up and causes the parent operation (signup, invitation, forgot-password) to fail with a 500 error.
2. **Synchronous delivery**: All email sends happen inline in the request-response cycle. A slow email API call blocks the response.
3. **No retry**: Failed sends are not retried.
4. **Inconsistent handling**: `createInvitation()` sends email after the transaction — if email fails, the user is created but notification fails. `signupWorkspace()` has the same issue. `forgotPassword()` returns `{ accepted: true }` even if email fails (it already swallows the org-not-found case).

### Fix Approach

#### Fix A — Catch errors and return structured failure (minimal, recommended for MVP)

**File**: [`org/apps/api/src/app/services/email.service.ts`](org/apps/api/src/app/services/email.service.ts:56)

Wrap the `this.resend.emails.send()` call in try-catch and return a structured result:

```typescript
private async send(input: { ... }): Promise<EmailResult> {
  if (!this.resend) {
    return { delivered: false, reason: 'No API key configured', preview: input.preview };
  }

  try {
    await this.resend.emails.send({ ... });
    return { delivered: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Unknown email error';
    console.error(`[EmailService] Failed to send email: ${reason}`);
    return { delivered: false, reason };
  }
}
```

Update the `EmailResult` type:
```typescript
type EmailResult = {
  delivered: boolean;
  reason?: string;
  preview?: Record<string, string>;
};
```

#### Fix B — Add warning logs

In each caller that sends email but already committed the transaction (e.g., `createInvitation()`, `signupWorkspace()`), check the `EmailResult` and log a warning if `delivered: false`.

```typescript
// In createInvitation(), after email send:
const emailResult = await emailService.sendInvitationEmail({...});
if (!emailResult.delivered) {
  console.warn(`[AuthService] Invitation email not delivered to ${result.user.email}: ${emailResult.reason ?? 'unknown'}`);
}
```

### Schema/Migration Changes

**None.** This is purely a code change.

### API Contract Changes

- `POST /auth/signup-workspace`, `POST /organizations/:id/invitations`, `POST /.../resend`, `POST /auth/forgot-password`: The `email` field in the response will now include `reason` when `delivered: false`.
- Previously, these endpoints would return 500 if email sending failed. Now they return 200/201 with `email.delivered: false`. This is a **behavioral improvement** — the main operation succeeds even if email notification fails.
- **Important**: The `email` field in the response payload leaks internal details about email delivery failures. Some APIs prefer to always return `{ email: { delivered: true } }` regardless of actual delivery (to avoid leaking info). This is a design decision.

### Edge Cases

1. **No API key configured**: Currently returns `{ delivered: false }` with preview data. After fix, it would also include `reason: 'No API key configured'`. This is useful for debugging in development.
2. **Rate limiting**: Resend API returns a 429. The catch block captures this. Future enhancement would be queue-based retry.
3. **False sense of success**: If email silently fails, the admin may think the invitation was sent successfully. Warning logs help, but a monitoring dashboard would be ideal (out of scope).

### What I'm Unsure About / Needs Decision

1. **Queue/async**: Should we introduce a message queue (the project already has [`queues`](org/libs/queues/src/lib/test.queue.ts)) for email delivery, or is synchronous + fallback sufficient for MVP?
2. **Response field leakage**: Should we still return `email: { delivered: true }` in the API response even if the email failed (to avoid leaking delivery status)? This is a security-vs-transparency trade-off.
3. **Logging**: Should we use the project's logger library ([`logger`](org/libs/logger/src/lib/logger.ts)) instead of `console.error`?

---

## Summary of All Changes

| # | File(s) | Change Type | Schema Migrations | API Breaking? |
|---|---------|-------------|-------------------|---------------|
| 1 | `auth.service.ts` login(), refresh(), resetPassword() | Logic addition | None | Yes — new error code |
| 1 | `login/page.tsx`, `change-password/page.tsx` | Frontend logic | — | — |
| 2 | `auth.service.ts` createInvitation() | Added null check + error throw | None | Yes — now errors when Default team missing |
| 3 | `team.service.ts` deleteTeam() | Added member count check | None | Yes — now returns 409 Conflict |
| 4 | `organizations.ts` GET /members | Role-based field projection | None | Yes — reduced fields for non-admins |
| 5 | `email.service.ts` send() + callers | Error handling + logging | None | Yes — no longer throws; returns `delivered: false` |

## Testing Impact

Each fix should have at minimum:
- **Issue 1**: Unit test for `login()` throwing `PASSWORD_CHANGE_REQUIRED` when `mustChangePassword: true`. Unit test for `resetPassword()` clearing `mustChangePassword`.
- **Issue 2**: Unit test for `createInvitation()` throwing when Default team is missing. Existing test for successful invitation with team should still pass.
- **Issue 3**: Unit test for `deleteTeam()` throwing `CONFLICT` when team has members. Existing test for successful deletion should still pass.
- **Issue 4**: Integration test for `GET /organizations/:id/members` verifying field filtering per role.
- **Issue 5**: Unit test for `EmailService.send()` returning `{ delivered: false, reason: '...' }` on API failure. Unit test for callers handling the gracefully returned result.

## Frontend Adaptation Required

1. **Issue 1**: Login page must handle `PASSWORD_CHANGE_REQUIRED` error and redirect to change-password.
2. **Issue 4**: Members page must handle reduced fields for non-admin roles (show "-" or "Restricted" for email/status columns).
