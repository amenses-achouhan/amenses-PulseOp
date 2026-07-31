# Plan: Resolve Port Collision Between Frontend (Next.js) and Backend (Fastify)

## 1. Problem Statement

In **local development**, running the backend and frontend concurrently causes a port collision:

- **Backend API** (Fastify) binds to `PORT` (default **3000**) — [`env.ts`](../org/apps/api/src/app/config/env.ts:6)
- **Frontend** (Next.js) dev server defaults to port **3000** — no port configured anywhere in [`next.config.js`](../org/apps/web/next.config.js) or [`package.json`](../org/apps/web/package.json)

Running `nx serve api` + `nx dev web` results in `EADDRINUSE` on port 3000 — whichever app starts second fails to bind.

### Why Docker doesn't have this problem

Docker **remaps host ports**, so both containers can listen on 3000 internally:

| Service | Container port | Host port (dev) | Host port (prod) |
|---------|---------------|-----------------|------------------|
| API     | 3000          | 3000            | 3000             |
| Web     | 3000          | **3001**        | **80**           |

The convention **already exists**: [`docker-compose.yml`](../org/infra/docker-compose.yml:99) maps web to host port `3001`, and [`org/.env.example`](../org/.env.example:6) declares `FRONTEND_URL="http://localhost:3001"`. Local dev simply fails to follow it.

---

## 2. Root Causes

| # | Cause | File | Evidence |
|---|-------|------|----------|
| 1 | API defaults to port 3000 | [`env.ts`](../org/apps/api/src/app/config/env.ts:6) | `PORT: z.coerce.number().default(3000)` |
| 2 | Next.js dev server defaults to 3000 | [`apps/web/package.json`](../org/apps/web/package.json) | No `dev` script, no `-p` flag; `@nx/next/plugin` infers `dev` → runs `next dev` |
| 3 | Web `start` (Docker) hardcodes port 3000 | [`Dockerfile.web`](../org/apps/web/Dockerfile.web:55) | `next start -p 3000` |
| 4 | `NEXT_PUBLIC_API_URL` undocumented | [`api.ts`](../org/apps/web/app/lib/api.ts:3) | Falls back to hardcoded `http://localhost:3000` |
| 5 | No root convenience scripts | [`org/package.json`](../org/package.json:5) | Only infra/prisma scripts exist |

---

## 3. Chosen Convention (canonical)

**API = port 3000, Web = port 3001** for local development.

This matches everything already in the repo:
- `FRONTEND_URL="http://localhost:3001"` in [`.env.example`](../org/.env.example:6)
- Docker dev host mapping `3001:3000` in [`docker-compose.yml`](../org/infra/docker-compose.yml:99)
- CORS config in [`security.ts`](../org/apps/api/src/app/plugins/security.ts:11) uses `env.FRONTEND_URL`

---

## 4. Implementation Steps

### Step 1 — Add `dev` / `start` scripts with explicit port to web

**File:** [`org/apps/web/package.json`](../org/apps/web/package.json)

Add scripts so `nx dev web` / `nx start web` always bind to 3001:

```json
{
  "scripts": {
    "dev": "next dev -p 3001",
    "build": "next build",
    "start": "next start -p 3001"
  }
}
```

> Nx `@nx/next/plugin` infers the `dev` / `start` targets from these package.json scripts (`devTargetName: "dev"`, `startTargetName: "start"` in [`nx.json`](../org/nx.json:35-36)), so this single change fixes both `nx dev web` and `nx start web`.

**Alternative considered (rejected):** passing `--port` args via nx.json `targetDefaults` — fragile across Nx versions and hidden from developers.

### Step 2 — Make the API port explicit in the global env file

**File:** [`org/.env.example`](../org/.env.example)

Ensure clarity that API owns 3000 and document the frontend variable:

```dotenv
# --- API ---
PORT=3000
HOST=0.0.0.0

# --- Frontend ---
# URL the browser uses to reach the API (Next.js reads NEXT_PUBLIC_* at build)
NEXT_PUBLIC_API_URL="http://localhost:3000"
FRONTEND_URL="http://localhost:3001"
```

Add the missing `NEXT_PUBLIC_API_URL` line (currently consumed at [`api.ts`](../org/apps/web/app/lib/api.ts:3) but never documented).

### Step 3 — Update Dockerfile.web comment/documentation (no functional change)

**File:** [`org/apps/web/Dockerfile.web`](../org/apps/web/Dockerfile.web:55)

Container port stays 3000 (compose remaps to 3001/80). Add a clarifying comment:

```dockerfile
# Container listens on 3000; docker-compose maps host 3001 (dev) or 80 (prod)
EXPOSE 3000
CMD ["node", "/app/node_modules/next/dist/bin/next", "start", "-p", "3000"]
```

No functional change — purely documenting the two-layer port model.

### Step 4 — Add root convenience scripts (optional but recommended)

**File:** [`org/package.json`](../org/package.json)

```json
"scripts": {
  "dev:api": "nx serve api",
  "dev:web": "nx dev web",
  "dev": "nx run-many -t serve dev --parallel=2"  // api uses 'serve', web uses 'dev'
}
```

> Note: `nx run-many` requires consistent target names, so prefer documenting two separate commands over a single combined one. A root `dev` script using `run-many -t serve dev` would be ambiguous; keep `dev:api` / `dev:web` explicit.

### Step 5 — Verify no other consumers depend on web being on 3000

Search the repo for hardcoded `3000`/`3001` references and confirm only:

- [`api.ts`](../org/apps/web/app/lib/api.ts:3) — API base (3000) ✅ correct
- [`Dockerfile.api`](../org/apps/api/Dockerfile.api:65) — EXPOSE 3000 ✅ correct
- [`Dockerfile.web`](../org/apps/web/Dockerfile.web:55) — container 3000, host remapped ✅ correct
- [`docker-compose.yml`](../org/infra/docker-compose.yml:46) API `3000:3000` ✅ correct
- [`docker-compose.yml`](../org/infra/docker-compose.yml:99) web `3001:3000` ✅ correct
- [`docker-compose.prod.yml`](../org/infra/docker-compose.prod.yml:61,105) ✅ correct (80:3000)
- [`playwright.config.ts`](../org/apps/api/playwright.config.ts) — E2E baseURL must point at **API** (3000) ✅

---

## 5. Verification

1. **Backend on 3000:** `cd org && npx nx serve api`
   - `curl http://localhost:3000/health` → 200
2. **Frontend on 3001:** `cd org && npx nx dev web`
   - `curl http://localhost:3001` → 200 HTML
3. **No collision:** both processes run simultaneously with no `EADDRINUSE` errors
4. **CORS:** login flow from `localhost:3001` → API `localhost:3000` works (Origin matches `FRONTEND_URL`)
5. **Docker still works:** `docker compose --env-file infra/.env.docker -f infra/docker-compose.yml up -d`
   - `http://localhost:3001` → web UI
   - `http://localhost:3000/health` → API

---

## 6. Files Touched (summary)

| File | Change |
|------|--------|
| [`org/apps/web/package.json`](../org/apps/web/package.json) | Add `dev`/`start` scripts with `-p 3001` |
| [`org/.env.example`](../org/.env.example) | Add `NEXT_PUBLIC_API_URL`, clarify port ownership |
| [`org/apps/web/Dockerfile.web`](../org/apps/web/Dockerfile.web) | Add comment (no functional change) |
| [`org/package.json`](../org/package.json) | Add `dev:api` / `dev:web` convenience scripts |
| [`org/apps/api/playwright.config.ts`](../org/apps/api/playwright.config.ts) | No change (verify baseURL = API 3000) |

**Explicitly NOT changed:** backend `PORT` default (stays 3000), docker-compose mappings (already correct), CORS config (already reads `FRONTEND_URL`).

---

## 7. Out of Scope

- Env hardening for `.env.production` (missing `JWT_SECRET`, `FRONTEND_URL`, `RESEND_API_KEY`) — flagged previously, tracked separately.
- Running both apps via a single process manager (PM2 / concurrently) — dev convenience only.
