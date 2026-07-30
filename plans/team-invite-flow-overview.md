# PulseOps — Team Invite Flow & Organization Hierarchy Analysis

> **Date:** 2026-07-30  
> **Scope:** Full-stack analysis of the organization hierarchy, role system, team membership, and invitation flow  
> **Codebase:** `amenses-PulseOp/Org/`

---

## 1. Organization Hierarchy Structure

### 1.1 Entity-Relationship Diagram

```mermaid
erDiagram
    Organization ||--o{ User : "OrganizationUsers"
    Organization ||--o{ OrganizationMember : members
    Organization ||--o{ Role : roles
    Organization ||--o{ Team : teams
    Organization ||--o{ Invitation : invitations
    Organization ||--o{ Session : sessions
    Organization ||--o{ WorkspaceSettings : settings
    Organization ||--|{ EmailVerificationToken : emailVerificationToken
    Organization ||--|{ PasswordResetToken : passwordResetTokens
    Organization |o--|| User : owner

    User ||--o{ Organization : "ownedOrganizations"
    User ||--o{ OrganizationMember : memberships
    User ||--o{ Invitation : invitations
    User ||--o{ Invitation : "createdInvitations"
    User ||--o{ Session : sessions
    User ||--o{ EmailVerificationToken : emailVerificationTokens
    User ||--o{ PasswordResetToken : passwordResetTokens

    OrganizationMember }|--|| Role : role
    OrganizationMember }|--o| Team : team

    Invitation }|--|| User : user
    Invitation }|--|| User : "creator"
    Invitation }|--|| Organization : organization
```

### 1.2 Core Models

#### Organization
- **Fields:** `id` (cuid), `name`, `slug` (unique), `phone?`, `ownerId?`, `status` (OrganizationStatus: `ACTIVE | SUSPENDED | DEACTIVATED`), `createdAt`, `updatedAt`
- **Owner:** Optional relation to `User` via `"OrganizationOwner"` — set during `signupWorkspace()`.
- **Roles:** The org creates all 5 default roles (`OWNER`, `ADMIN`, `PROJECT_MANAGER`, `TECH_LEAD`, `DEVELOPER`) at signup.
- **Teams:** A `"Default"` team is created at signup; members are assigned to a team when invited.

#### User
- **Fields:** `id`, `organizationId`, `name?`, `email`, `passwordHash`, `status` (UserStatus), `mustChangePassword`, `emailVerifiedAt?`, `lastLoginAt?`, timestamps
- **Unique constraint:** `@@unique([organizationId, email])` — each user belongs to exactly one org, but is identified uniquely per org by email.
- **Status lifecycle for invited users:** `PENDING_INVITATION` (created) → `INVITED` (after email sent) → `ACTIVE` (after completing invitation) — vs. for signing up directly: `ACTIVE` (immediate).

#### OrganizationMember (Join Table)
- **Fields:** `id`, `organizationId`, `userId`, `roleId`, `teamId?`, `status` (MemberStatus: `INVITED | ACTIVE | SUSPENDED | DEACTIVATED`), `invitedBy?`, `joinedAt?`, timestamps
- **Unique constraint:** `@@unique([organizationId, userId])` — one membership per user per org.
- **Index:** `@@index([organizationId, status])` — enables efficient queries for filtering members by status within an org.
- **Relations:** Links `Role` (required), `User` (required), `Team` (optional).

#### Role
- **Fields:** `id`, `organizationId`, `name` (RoleName enum), `createdAt`
- **Unique constraint:** `@@unique([organizationId, name])` — each role name can exist only once per org.
- **No `rank` field in schema** — rank is defined as a hardcoded constant in [`auth.guard.ts`](org/apps/api/src/app/services/auth.guard.ts:5-11).

#### Team
- **Fields:** `id`, `organizationId`, `name`, `createdAt`
- **Unique constraint:** `@@unique([organizationId, name])` — team name is unique per org.
- **Members counter:** `TeamService.listTeams()` and `TeamService.getTeam()` include `_count.members` via Prisma count relation.

#### Invitation
- **Fields:** `id` (cuid), `organizationId`, `userId`, `inviteTokenHash` (unique), `expiresAt`, `status` (InvitationStatus: `PENDING | ACCEPTED | EXPIRED | REVOKED`), `acceptedAt?`, `createdBy`, `resendCount` (default 0), `createdAt`, `updatedAt`
- **Creator relation:** Uses a named relation `"InvitationCreator"` linking `createdBy` to `User.id` — this is separate from the `userId` relation (the invited user).
- **Indexes:** `@@index([organizationId, status])`, `@@index([userId])`

---

## 2. Role Hierarchy & Permissions

### 2.1 Role Rank Definitions

Defined in [`auth.guard.ts`](org/apps/api/src/app/services/auth.guard.ts:5-11):

| Role               | Rank |
|--------------------|------|
| `OWNER`            | 5    |
| `ADMIN`            | 4    |
| `PROJECT_MANAGER`  | 3    |
| `TECH_LEAD`        | 2    |
| `DEVELOPER`        | 1    |

### 2.2 Permission Matrix

| Operation                          | Required Role(s)   | Enforced In                                          | Notes                                           |
|------------------------------------|--------------------|------------------------------------------------------|-------------------------------------------------|
| List organization members          | Any active member  | [`organizations.ts`](org/apps/api/src/app/routes/organizations.ts:33-60) | Only checks org-level membership |
| Invite new member                  | `OWNER`, `ADMIN`   | [`organizations.ts`](org/apps/api/src/app/routes/organizations.ts:73) | Plus `canInviteRole` check below |
| Resend invitation                  | `OWNER`, `ADMIN`   | [`organizations.ts`](org/apps/api/src/app/routes/organizations.ts:107) | |
| Create team                        | `OWNER`, `ADMIN`   | [`teams.ts`](org/apps/api/src/app/routes/teams.ts:26) | |
| Delete team                        | `OWNER`, `ADMIN`   | [`teams.ts`](org/apps/api/src/app/routes/teams.ts:78) | |
| List teams                         | Any active member  | [`teams.ts`](org/apps/api/src/app/routes/teams.ts:43-50) | No role check, just authentication |
| Get team details                   | Any active member  | [`teams.ts`](org/apps/api/src/app/routes/teams.ts:55-70) | No role check, just authentication |
| View invitation (by token)         | **Public**         | [`invitations.ts`](org/apps/api/src/app/routes/invitations.ts:13-20) | No authentication required |
| Complete invitation (accept)       | **Public**         | [`auth.ts`](org/apps/api/src/app/routes/auth.ts:149-166) | No authentication required |
| Change password                    | Authenticated      | [`auth.ts`](org/apps/api/src/app/routes/auth.ts:168-195) | |

### 2.3 `canInviteRole()` Rules

Defined in [`auth.guard.ts`](org/apps/api/src/app/services/auth.guard.ts:74-84):

```typescript
// OWNER can invite anyone (rank <= 5)
OWNER  → OWNER, ADMIN, PROJECT_MANAGER, TECH_LEAD, DEVELOPER

// ADMIN can invite roles with rank < 4 (strictly lower)
ADMIN  → PROJECT_MANAGER, TECH_LEAD, DEVELOPER

// Everyone else cannot invite at all
```

**Key detail:** ADMIN cannot invite another ADMIN or an OWNER. This ensures the top two roles are self-elevating only (or created via signup for OWNER).

### 2.4 `assertRole()` Behavior

Defined in [`auth.guard.ts`](org/apps/api/src/app/services/auth.guard.ts:56-72):

- If `request.auth` is not set → returns `401` (though this should be unreachable if `authenticate()` is used as preHandler).
- If the user's role is not in the `allowed` list → returns `403`.
- Returns `true` if allowed, `false` if not (the route handler must `return` after `assertRole` returns `false`).

---

## 3. Complete Invitation Flow

### 3.1 Flow Diagram

```mermaid
sequenceDiagram
    participant Admin as Admin/Owner (Web UI)
    participant Web as Next.js Frontend
    participant API as Fastify Backend
    participant DB as PostgreSQL
    participant Email as Resend (Email)

    Note over Admin,Email: Step 1: Creating an Invitation
    Admin->>Web: Fill invite form (name, email, role, team)
    Web->>API: POST /organizations/:id/invitations
    Note over API: Auth required + OWNER/ADMIN + canInviteRole
    API->>DB: BEGIN TRANSACTION
    API->>DB: Lookup organization, role, team
    API->>DB: Create User (PENDING_INVITATION)
    API->>DB: Create OrganizationMember (INVITED)
    API->>DB: Create Invitation (PENDING, hashed token)
    API->>DB: COMMIT
    API->>Email: sendInvitationEmail()
    API->>DB: Update user status → INVITED
    API-->>Web: 201 { invitation, user, member, email }
    Web-->>Admin: Show success message with email preview

    Note over Admin,Email: Step 2: Invited User Accepts
    User->>Web: Opens /invite/:token
    Web->>API: GET /invitations/:token
    API->>DB: Find invitation by tokenHash
    API-->>Web: { email, organizationName, expiresAt, mustChangePassword }
    Web-->>User: Show invitation details + form
    User->>Web: Enter temp password + new password
    Web->>API: POST /auth/complete-invitation
    API->>DB: Verify invitation (PENDING, not expired)
    API->>DB: Verify temporaryPassword
    API->>DB: BEGIN TRANSACTION
    API->>DB: Update user → ACTIVE, set new password
    API->>DB: Update member → ACTIVE, set joinedAt
    API->>DB: Update invitation → ACCEPTED, set acceptedAt
    API->>DB: COMMIT
    API->>API: Issue auth cookies (access + refresh tokens)
    API-->>Web: { user, organization, member }
    Web->>User: Redirect to /dashboard
```

### 3.2 Step-by-Step: Creating an Invitation

#### Entry Point: Members Page
**Frontend:** [`members/page.tsx`](org/apps/web/app/members/page.tsx:61-96)
1. Admin navigates to `/members` — the page loads members via `GET /organizations/:id/members` and teams via `GET /teams`.
2. Admin fills out the invite form: `name`, `email`, `role` (dropdown), optional `teamId` (dropdown).
3. On submit, `POST /organizations/:id/invitations` with JSON body `{ name, email, role, teamId? }`.

#### Backend Route Handler
**Route:** [`organizations.ts`](org/apps/api/src/app/routes/organizations.ts:62-96)
1. **PreHandler:** `authenticate()` — verifies JWT cookie, looks up active OrganizationMember, sets `request.auth`.
2. **Org access check:** `request.auth.organizationId === params.id`
3. **Role check:** `assertRole(request, reply, ['OWNER', 'ADMIN'])` — only OWNER/ADMIN can invite.
4. **Invite permission check:** `canInviteRole(request.auth.role, body.role)` — an ADMIN cannot invite another ADMIN or an OWNER.
5. Calls `authService.createInvitation()`.

#### Service: createInvitation()
**Service:** [`auth.service.ts`](org/apps/api/src/app/services/auth.service.ts:325-423)
1. Normalize email, generate random temporary password (via `randomTemporaryPassword()`), hash it.
2. Generate random invite token (via `randomToken()`), hash it.
3. **Transaction (atomic):**
   - Fetch `Organization` (must exist).
   - Fetch `Role` by `organizationId + name` (must exist).
   - Fetch `Team` — if `teamId` provided, find that team (scoped to org); otherwise find team named `"Default"`; if neither found, `team` is `null`.
   - **Create `User`** with status `PENDING_INVITATION`, `mustChangePassword: true`.
   - **Create `OrganizationMember`** with status `INVITED`, linking user, role, team, and `invitedBy` set to `createdBy` (the inviter's userId).
   - **Create `Invitation`** with hashed token, expiration (`INVITATION_TTL_HOURS` env var), status `PENDING`, `createdBy`.
4. **Send email** via `emailService.sendInvitationEmail()` — includes temporary password and accept URL (`{FRONTEND_URL}/invite/{token}`).
5. **Update user status** to `INVITED` (outside the transaction).
6. Return `{ invitation, user, member, email }`.

### 3.3 Step-by-Step: Viewing an Invitation

#### Entry Point: Invite Page
**Frontend:** [`invite/[token]/page.tsx`](org/apps/web/app/invite/[token]/page.tsx:18-33)
1. User opens the invite link in email: `{FRONTEND_URL}/invite/{token}`.
2. On mount, `GET /invitations/{token}` is called (the raw token, not hashed).

#### Backend Route
**Route:** [`invitations.ts`](org/apps/api/src/app/routes/invitations.ts:13-20)
- **No authentication required.** This is a public endpoint.
- Calls `authService.getInvitation(token)`.

#### Service: getInvitation()
**Service:** [`auth.service.ts`](org/apps/api/src/app/services/auth.service.ts:426-452)
1. Hash the raw token, look up `Invitation` by `inviteTokenHash`, include `user` and `organization`.
2. **Validity checks:**
   - If `invitation` is null or status is not `PENDING` → throw `VALIDATION_ERROR` ("Invitation is invalid").
   - If `expiresAt <= now` → update status to `EXPIRED`, throw `VALIDATION_ERROR` ("Invitation has expired").
3. Return `{ email, name, organizationName, expiresAt, mustChangePassword }`.

### 3.4 Step-by-Step: Accepting an Invitation (Complete)

#### Frontend: Invite Page Form
**Frontend:** [`invite/[token]/page.tsx`](org/apps/web/app/invite/[token]/page.tsx:35-56)
1. User sees their email, organization name, and expiration date.
2. User enters the **temporary password** (received in email) and a **new password** (min 8 chars).
3. On submit, `POST /auth/complete-invitation` with `{ token, temporaryPassword, newPassword }`.

#### Backend Route
**Route:** [`auth.ts`](org/apps/api/src/app/routes/auth.ts:149-166)
- **Rate limit:** 5 requests per minute.
- **No authentication required.** The token + temporaryPassword serve as the credential.
- Validates body with `completeInvitationSchema`: `token` (min 16), `temporaryPassword` (min 1), `newPassword` (min 8).
- Calls `authService.completeInvitation(app, reply, body)`.

#### Service: completeInvitation()
**Service:** [`auth.service.ts`](org/apps/api/src/app/services/auth.service.ts:455-540)
1. Hash the raw token, look up `Invitation` by `inviteTokenHash`, include `user` and `organization`.
2. **Validity checks:**
   - If `invitation` is null or status is not `PENDING` → throw error.
   - If `expiresAt <= now` → throw error (does NOT auto-expire here, unlike `getInvitation`).
3. **Verify temporary password** against stored `passwordHash` using `verifyPassword()`.
4. Hash the new password.
5. **Transaction (atomic):**
   - **Update `User`:** set `passwordHash` to new hash, `mustChangePassword: false`, `status: 'ACTIVE'`, `emailVerifiedAt: now()`, `lastLoginAt: now()`.
   - **Update `OrganizationMember`:** set `status: 'ACTIVE'`, `joinedAt: now()` (identified by `organizationId_userId` composite unique).
   - **Update `Invitation`:** set `status: 'ACCEPTED'`, `acceptedAt: now()`.
6. **Issue auth cookies** via `issueAuthCookies()` — sets `access` and `refresh` JWT cookies (httpOnly, sameSite lax, secure based on env).
7. Return `{ user, organization, member }`.

### 3.5 Step-by-Step: Resending an Invitation

#### Backend Route
**Route:** [`organizations.ts`](org/apps/api/src/app/routes/organizations.ts:98-119)
- `POST /organizations/:id/invitations/:invitationId/resend`
- **Requires auth** + **OWNER or ADMIN** role.
- Calls `authService.resendInvitation(invitationId, organizationId)`.

#### Service: resendInvitation()
**Service:** [`auth.service.ts`](org/apps/api/src/app/services/auth.service.ts:542-598)
1. Find invitation by `id` and `organizationId`, include `user` and `organization`.
2. **Guard checks:**
   - If not found or status is not `PENDING` → throw `CONFLICT` ("Invitation cannot be resent").
   - If `resendCount >= 3` → throw `CONFLICT` ("Invitation resend limit reached").
3. Generate new temporary password, hash it. Generate new invite token, hash it.
4. **Transaction:**
   - Update `User`: set new `passwordHash`, `status: 'INVITED'`, `mustChangePassword: true`.
   - Update `Invitation`: set new `inviteTokenHash`, new `expiresAt`, increment `resendCount`.
5. Send new invitation email.
6. Return `{ invitation, email }`.

---

## 4. Who Can Invite Whom — Summary

| Inviter Role | Can Invite These Roles                                      |
|--------------|-------------------------------------------------------------|
| `OWNER`      | `OWNER`, `ADMIN`, `PROJECT_MANAGER`, `TECH_LEAD`, `DEVELOPER` |
| `ADMIN`      | `PROJECT_MANAGER`, `TECH_LEAD`, `DEVELOPER`                  |
| `PROJECT_MANAGER` | Cannot invite                                           |
| `TECH_LEAD`  | Cannot invite                                               |
| `DEVELOPER`  | Cannot invite                                               |

**Rule:** `canInviteRole(inviterRole, targetRole)` checks `roleRank[targetRole] <= roleRank[inviterRole]` for OWNER (allowing equal), and `roleRank[targetRole] < roleRank[inviterRole]` for ADMIN (strictly lower). Any role below ADMIN returns `false`.

---

## 5. Team Membership Structure

### 5.1 How Teams Relate to Members

- The `OrganizationMember.teamId` field is **optional** (`String?`).
- A member can belong to **zero or one** team at a time.
- There is **no separate TeamMember model** — team membership is a field on `OrganizationMember`.
- The `Team.members` relation points to `OrganizationMember[]` — a team can have many members.

### 5.2 Team Creation

- **Route:** `POST /teams` — requires `OWNER` or `ADMIN`.
- **Service:** [`team.service.ts`](org/apps/api/src/app/services/team.service.ts:7-31) — validates name length (>= 2), checks for duplicates (`organizationId_name` unique), creates team.
- **Default team:** Created during `signupWorkspace()` with name `"Default"`. This team is used as the fallback when inviting a member without specifying a teamId.

### 5.3 Team Assignment During Invitation

In `createInvitation()` at [`auth.service.ts:352-358`](org/apps/api/src/app/services/auth.service.ts:352-358):
1. If `input.teamId` is provided → lookup team by id + scoped to organization.
2. If `input.teamId` is **not** provided → lookup team named `"Default"` in the organization.
3. If the lookup returns `null` (team not found), the member is created **without** a team.

### 5.4 Team Listing & Details

- **`GET /teams`** — returns all teams for the user's organization with `_count.members`. Any authenticated member can list teams.
- **`GET /teams/:id`** — returns single team with `_count.members`, scoped to organization. Any authenticated member can view.
- **`DELETE /teams/:id`** — requires `OWNER` or `ADMIN`. Does **not** check if members are still assigned to the team (no cascade protection — members losing their team reference could be a silent issue).

---

## 6. Frontend Data Flow

### 6.1 Members Page (`/members`)

**File:** [`members/page.tsx`](org/apps/web/app/members/page.tsx)

1. **Initial load:**
   - `GET /organizations/:id/members` → populates members table (name, email, role, team, status).
   - `GET /teams` → populates team dropdown for invite form.
   - The `organizationId` is retrieved from the auth context (likely from the auth provider or cookie).

2. **Invite form:**
   - Fields: `name` (required), `email` (required, type=email), `role` (select, defaults to DEVELOPER), `teamId` (select, optional, only shown when teams exist).
   - On submit, sends `POST /organizations/:id/invitations` with `{ name, email, role, teamId? }`.
   - On success: shows success message (including email preview if in dev mode), reloads member list, resets form.

3. **Members table:**
   - Columns: Name, Email, Role, Team, Status.
   - Data sourced from `GET /organizations/:id/members` response.

### 6.2 Invite Page (`/invite/[token]`)

**File:** [`invite/[token]/page.tsx`](org/apps/web/app/invite/[token]/page.tsx)

1. **Initial load:**
   - Extracts `token` from URL params.
   - Calls `GET /invitations/{token}` (public API).
   - Displays: `"{email} invited to {organizationName}. Expires {expiresAt}."`

2. **Acceptance form:**
   - Fields: `temporaryPassword` (required), `newPassword` (required, min 8 chars).
   - On submit, sends `POST /auth/complete-invitation` with `{ token, temporaryPassword, newPassword }`.
   - On success: redirects to `/dashboard`.
   - On error: displays error message.

### 6.3 API Utility

**File:** [`api.ts`](org/apps/web/app/lib/api.ts)
- Base URL from `NEXT_PUBLIC_API_URL` env var (default `http://localhost:3000`).
- All requests use `credentials: 'include'` for cookie-based auth.
- `Content-Type: application/json` is set by default.
- Custom `ApiError` class with `code`, `message`, `status`.

---

## 7. Authentication Guard

### 7.1 `authenticate()` — How Requests Are Authenticated

**File:** [`auth.guard.ts`](org/apps/api/src/app/services/auth.guard.ts:13-54)

1. **Extract token:** Reads `request.cookies[authCookieNames.access]` (the access JWT cookie).
2. **Verify JWT:** Uses Fastify's JWT verification to decode the payload.
3. **Lookup member:** Queries `OrganizationMember` by `id: payload.memberId`, `userId: payload.sub`, `organizationId: payload.organizationId` with all three entities having `ACTIVE` status (member, organization, user).
4. **Set `request.auth`:** If valid, sets `request.auth` with `{ userId, organizationId, memberId, role, email }`.
5. **Failure cases:**
   - No token → `401` "Authentication required".
   - Member/org/user not active → `401` "Session is no longer active".
   - Invalid/expired JWT → `401` "Invalid or expired token".

### 7.2 JWT Payload Structure

Based on [`auth.service.ts`](org/apps/api/src/app/services/auth.service.ts:19-25) and the `issueAuthCookies` calls:
```typescript
type JwtInput = {
  userId: string;      // payload.sub
  organizationId: string;
  memberId: string;
  role: RoleName;
  email: string;
};
```

---

## 8. Key Observations & Potential Issues

### 8.1 Design Strengths
1. **Atomic invitation creation:** The user, member, and invitation are created in a single transaction — no orphaned records.
2. **Temporary password + token dual-factor:** The invitee needs both the URL token and the temporary password (sent in email), providing two-factor verification for acceptance.
3. **Role hierarchy with numeric rank:** Simple and extensible — new roles can be added with appropriate rank values.
4. **Rate limiting on auth endpoints:** Login (5/min), complete-invitation (5/min), refresh (10/min), forgot/reset password (2-3/hour).

### 8.2 Potential Issues

#### 8.2.1 "Default" Team Fallback Fragility
In [`auth.service.ts:352-358`](org/apps/api/src/app/services/auth.service.ts:352-358), when no `teamId` is provided, the code looks for a team named `"Default"`. If this team is deleted, the lookup returns `null` and the member gets no team assignment — without any error or warning.

#### 8.2.2 No Protection Against Deleting a Team With Members
In [`team.service.ts:62-74`](org/apps/api/src/app/services/team.service.ts:62-74), `deleteTeam` does not check if the team has assigned members. Members will have their `teamId` point to a deleted team, resulting in null/empty team display without notification.

#### 8.2.3 Race Condition: `getInvitation` Auto-Expire vs `completeInvitation`
`getInvitation()` (line 439) updates the status to `EXPIRED` if past expiration, while `completeInvitation()` (line 475) does **not** auto-expire. A user could fetch invitation details (which auto-expires it if past due) and then be unable to accept. This is actually correct behavior — once expired, acceptance should fail.

#### 8.2.4 Email Delivery Is Best-Effort
The email service returns `{ delivered: false, preview }` when no Resend API key is configured ([`email.service.ts:62-63`](org/apps/api/src/app/services/email.service.ts:62-63)). The invitation is still created and the temporary password is included in the API response, which works for development but means in production, a failed email delivery means the user cannot proceed.

#### 8.2.5 No Re-Invitation for Existing Users
The `createInvitation()` method always creates a **new User** record, even if a user with the same email already exists in the organization (checked via `@@unique([organizationId, email])` which would throw). If an invitation needs to be re-sent, the `resendInvitation()` method must be used instead.

#### 8.2.6 Invitation Creator Is Not Validated
The `createdBy` field is populated from `request.auth.userId` at the route level ([`organizations.ts:84`](org/apps/api/src/app/routes/organizations.ts:84)). While the route checks `assertRole`, there is no explicit check that the user referenced by `createdBy` actually has the role claimed. This is low-risk because authentication ensures the token is valid.

#### 8.2.7 Members List Access — No Role Filtering
`GET /organizations/:id/members` returns all members regardless of the requester's role. Any active member can see all other members' details, including roles and team assignments.

#### 8.2.8 Resend Limit Is Hardcoded
The max resend count (`3`) is hardcoded in [`auth.service.ts:550`](org/apps/api/src/app/services/auth.service.ts:550). This could be made configurable.

#### 8.2.9 `signupWorkspace` Sets User to `ACTIVE` Without Email Verification
The initial signing user is set to `ACTIVE` status immediately ([`auth.service.ts:109`](org/apps/api/src/app/services/auth.service.ts:109)), with an email verification token created separately. The user can access the system before verifying their email — email verification is enforced at login ([`auth.service.ts:236`](org/apps/api/src/app/services/auth.service.ts:236)), which checks `emailVerifiedAt`.

#### 8.2.10 No `rank` Field in the Database Schema
Role rank is defined as a TypeScript constant ([`auth.guard.ts:5-11`](org/apps/api/src/app/services/auth.guard.ts:5-11)) rather than in the database schema. Any changes to role hierarchy require a code change and deployment.

### 8.3 Summary Table of Key Files

| File | Purpose |
|------|---------|
| [`org/prisma/schema.prisma`](org/prisma/schema.prisma) | Data models, enums, relations, indexes |
| [`org/apps/api/src/app/services/auth.service.ts`](org/apps/api/src/app/services/auth.service.ts) | Core auth logic: signup, login, invitation CRUD, password mgmt |
| [`org/apps/api/src/app/services/auth.guard.ts`](org/apps/api/src/app/services/auth.guard.ts) | Auth middleware: authenticate(), assertRole(), canInviteRole() |
| [`org/apps/api/src/app/services/team.service.ts`](org/apps/api/src/app/services/team.service.ts) | Team CRUD operations |
| [`org/apps/api/src/app/services/email.service.ts`](org/apps/api/src/app/services/email.service.ts) | Email sending via Resend (verification, invitation, password reset) |
| [`org/apps/api/src/app/routes/auth.ts`](org/apps/api/src/app/routes/auth.ts) | Auth API endpoints (signup, login, complete-invitation, etc.) |
| [`org/apps/api/src/app/routes/invitations.ts`](org/apps/api/src/app/routes/invitations.ts) | Public invitation lookup by token |
| [`org/apps/api/src/app/routes/organizations.ts`](org/apps/api/src/app/routes/organizations.ts) | Org member listing, invitation creation & resend |
| [`org/apps/api/src/app/routes/teams.ts`](org/apps/api/src/app/routes/teams.ts) | Team CRUD endpoints |
| [`org/apps/web/app/invite/[token]/page.tsx`](org/apps/web/app/invite/[token]/page.tsx) | Invitation acceptance frontend page |
| [`org/apps/web/app/members/page.tsx`](org/apps/web/app/members/page.tsx) | Members listing and invite form frontend page |
| [`org/apps/web/app/lib/api.ts`](org/apps/web/app/lib/api.ts) | Frontend API client with cookie-based auth |
