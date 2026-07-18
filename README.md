# PulseOps

> A production-grade monorepo powered by **Nx + pnpm**, featuring a **Fastify API**, **Next.js Web**, **BullMQ Worker**, **Prisma ORM**, **PostgreSQL**, and **Redis** — all fully containerized with Docker.

---

## Architecture

```mermaid
graph TB
    subgraph "Client"
        BROWSER[Browser :3001]
    end

    subgraph "Docker Network: pulseops-network"
        WEB[pulseops-web<br/>Next.js :3000→:3001]
        API[pulseops-api<br/>Fastify :3000]
        WORKER[pulseops-worker<br/>BullMQ Worker]
        PG[(PostgreSQL 17<br/>:5432)]
        REDIS[(Redis 7<br/>:6379)]
    end

    BROWSER -->|HTTP| WEB
    WEB -->|HTTP via Docker DNS| API
    API -->|Prisma| PG
    WORKER -->|ioredis| REDIS
    WORKER -->|Prisma| PG
    WORKER -->|BullMQ| REDIS
```

---

## Folder Structure

```
amenses-PulseOp/
├── org/
│   ├── apps/
│   │   ├── api/                    # Fastify API server
│   │   │   ├── src/
│   │   │   │   ├── main.ts         # Entry point
│   │   │   │   └── app/
│   │   │   │       ├── app.ts      # Fastify app + autoload
│   │   │   │       ├── plugins/    # Fastify plugins (Prisma, etc.)
│   │   │   │       ├── routes/     # Route handlers (health, root, test)
│   │   │   │       ├── services/   # Business logic
│   │   │   │       └── types/      # TypeScript declarations
│   │   │   ├── package.json
│   │   │   ├── Dockerfile.api
│   │   │   └── tsconfig.app.json
│   │   │
│   │   ├── web/                    # Next.js web application
│   │   │   ├── src/
│   │   │   ├── package.json
│   │   │   ├── Dockerfile.web
│   │   │   └── tsconfig.app.json
│   │   │
│   │   └── worker/                 # BullMQ background worker
│   │       ├── src/
│   │       ├── package.json
│   │       ├── Dockerfile.worker
│   │       └── tsconfig.app.json
│   │
│   ├── libs/
│   │   ├── config/                 # Environment config (Zod validated)
│   │   ├── data-access/            # Prisma ORM layer
│   │   │   ├── prisma/             # Schema + client
│   │   │   └── repositories/       # Data access repositories
│   │   ├── logger/                 # Pino structured logger
│   │   ├── queues/                 # BullMQ queue definitions
│   │   └── redis/                  # Redis connection (ioredis)
│   │
│   ├── prisma/
│   │   ├── schema.prisma           # Prisma schema
│   │   └── migrations/             # Database migrations
│   │
│   ├── infra/
│   │   ├── docker-compose.yml      # Development compose
│   │   ├── docker-compose.prod.yml # Production compose
│   │   ├── .env.docker             # Docker environment vars
│   │   ├── .env.production         # Production environment vars
│   │   └── .env                    # Local environment vars
│   │
│   ├── package.json                # Root package.json
│   ├── pnpm-workspace.yaml         # pnpm workspace config
│   ├── pnpm-lock.yaml              # Lock file
│   ├── nx.json                     # Nx configuration
│   ├── tsconfig.base.json          # Base TypeScript config
│   ├── tsconfig.json               # Root TypeScript config
│   └── .gitignore
│
└── README.md
```

---

## Tech Stack

| Layer | Technology | Version |
|---|---|---|
| **Monorepo** | Nx + pnpm workspaces | Nx 23.0.1 |
| **API** | Fastify | 5.2.1 |
| **Web** | Next.js | 16.1.6 |
| **Worker** | BullMQ | 5.80.2 |
| **ORM** | Prisma | 6.19.3 |
| **Database** | PostgreSQL | 17 |
| **Cache/Queue** | Redis | 7 |
| **Logger** | Pino | 10.3.1 |
| **Validation** | Zod | 4.4.3 |
| **Language** | TypeScript | 5.9.3 |
| **Runtime** | Node.js | 22 |
| **Containerization** | Docker + Docker Compose | Alpine-based images |

---

## Docker Architecture

All services run on the `pulseops-network` bridge network with DNS-based service discovery.

| Service | Image | Port | Health Check |
|---|---|---|---|
| `pulseops-api` | Fastify API (multi-stage build) | `3000 → 3000` | Node.js HTTP check |
| `pulseops-web` | Next.js (multi-stage build) | `3001 → 3000` | wget check |
| `pulseops-worker` | BullMQ worker (multi-stage build) | — | — |
| `pulseops-postgres` | `postgres:17` | `5432 → 5432` | `pg_isready` |
| `pulseops-redis` | `redis:7-alpine` | `6379 → 6379` | `redis-cli ping` |

### Dependency Chain

```
postgres (healthy) ──┬──→ api (healthy) ────→ web (healthy)
redis (healthy) ─────┘
postgres (healthy) ──┬──→ worker
redis (healthy) ─────┘
```

---

## Local Setup

### Prerequisites

- [Node.js](https://nodejs.org/) v22+
- [pnpm](https://pnpm.io/) v10.34+
- [Docker](https://docs.docker.com/get-docker/) + Docker Compose

### Quick Start

```bash
# 1. Clone the repository
git clone <repo-url>
cd amenses-PulseOp/org

# 2. Install dependencies
pnpm install

# 3. Copy environment file
cp .env.example .env

# 4. Start all services (builds Docker images automatically)
docker compose -f infra/docker-compose.yml up -d --build

# 5. Verify everything is running
docker compose -f infra/docker-compose.yml ps

# 6. Access services
#    Web:  http://localhost:3001
#    API:  http://localhost:3000/health
```

---

## Environment Variables

### `.env.example` (Local Development)

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/pulseops?schema=public"
HOST=0.0.0.0
PORT=3000
REDIS_URL="redis://localhost:6379"
NODE_ENV=development
```

### `infra/.env.docker` (Docker Compose)

```env
POSTGRES_DB=pulseops
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_PORT=5432
REDIS_PORT=6379
```

> **Note:** API and Worker services receive `DATABASE_URL` and `REDIS_URL` via `docker-compose.yml` environment variables pointing to Docker DNS hostnames (`postgres`, `redis`).

---

## Ports

| Port | Service | Protocol |
|---|---|---|
| `3000` | API (Fastify) | HTTP |
| `3001` | Web (Next.js) | HTTP |
| `5432` | PostgreSQL | TCP |
| `6379` | Redis | TCP |

---

## Docker Commands

```bash
# Start all services (build if needed)
docker compose -f infra/docker-compose.yml up -d --build

# View running containers
docker compose -f infra/docker-compose.yml ps

# View logs (all services)
docker compose -f infra/docker-compose.yml logs -f

# View logs (specific service)
docker compose -f infra/docker-compose.yml logs -f api
docker compose -f infra/docker-compose.yml logs -f worker
docker compose -f infra/docker-compose.yml logs -f web

# Rebuild a specific service
docker compose -f infra/docker-compose.yml up -d --build api

# Stop all services
docker compose -f infra/docker-compose.yml down

# Stop and remove volumes (fresh start)
docker compose -f infra/docker-compose.yml down -v

# Stop, remove volumes, and rebuild
docker compose -f infra/docker-compose.yml down -v && docker compose -f infra/docker-compose.yml up -d --build
```

---

## pnpm Commands

```bash
# Install all dependencies
pnpm install

# Run Prisma generate
pnpm prisma generate --schema prisma/schema.prisma

# Run Prisma migrations (development)
pnpm prisma migrate dev --schema prisma/schema.prisma

# Run Prisma migrations (production)
pnpm prisma migrate deploy --schema prisma/schema.prisma

# Start Docker infra (postgres + redis)
pnpm infra:up

# Stop Docker infra
pnpm infra:down

# Start Nx graph visualization
pnpm nx graph
```

---

## Prisma Commands

```bash
# Generate Prisma client
pnpm prisma generate --schema prisma/schema.prisma

# Create a new migration
pnpm prisma migrate dev --name <migration-name> --schema prisma/schema.prisma

# Deploy migrations to production
pnpm prisma migrate deploy --schema prisma/schema.prisma

# Open Prisma Studio (visual DB browser)
pnpm prisma studio --schema prisma/schema.prisma

# Reset database (development only)
pnpm prisma migrate reset --schema prisma/schema.prisma

# Check Prisma schema validity
pnpm prisma validate --schema prisma/schema.prisma
```

---

## API Endpoints

| Method | Endpoint | Description | Status |
|---|---|---|---|
| `GET` | `/health` | Infrastructure health check (DB) | `200` or `503` |
| `GET` | `/` | API info + DB connection status | `200` |

### Example Responses

**`GET /health`**
```json
{ "status": "ok" }
```

**`GET /`**
```json
{
  "name": "PulseOps API",
  "status": "running",
  "database": "connected"
}
```

---

## Nx Workspace Overview

| Package | Scope | Description |
|---|---|---|
| `@org/api` | App | Fastify API server |
| `@org/web` | App | Next.js web application |
| `@org/worker` | App | BullMQ background worker |
| `@pulseops/config` | Lib | Zod-validated environment config |
| `@pulseops/data-access` | Lib | Prisma ORM + repositories |
| `@pulseops/logger` | Lib | Pino structured logging |
| `@pulseops/queues` | Lib | BullMQ queue definitions |
| `@pulseops/redis` | Lib | ioredis Redis connection |

### Useful Nx Commands

```bash
# Visualize project graph
pnpm nx graph

# Build API
pnpm nx build api

# Build Worker
pnpm nx build worker

# Run API
pnpm nx serve api

# Run linting
pnpm nx lint api

# Run tests
pnpm nx test api
```

---

## Troubleshooting

### Prisma client not found in Docker

If you see `Cannot find module '.prisma/client/default'`:
```bash
# Rebuild the image to regenerate Prisma client
docker compose -f infra/docker-compose.yml up -d --build api
```

### Container shows "unhealthy"

```bash
# Check container logs
docker compose -f infra/docker-compose.yml logs api

# Check healthcheck status
docker inspect --format='{{json .State.Health}}' pulseops-api

# Restart the service
docker compose -f infra/docker-compose.yml restart api
```

### Port already in use

```bash
# Find process using the port
netstat -ano | findstr :3000

# Stop all containers
docker compose -f infra/docker-compose.yml down
```

### Fresh start (clean database)

```bash
docker compose -f infra/docker-compose.yml down -v
docker compose -f infra/docker-compose.yml up -d --build
```

### pnpm install fails

```bash
# Clear pnpm store
pnpm store prune

# Delete node_modules and reinstall
Remove-Item -Recurse -Force node_modules
pnpm install
```

---

## Development Workflow

### Day 1: Setup

```bash
git clone <repo-url>
cd amenses-PulseOp/org
pnpm install
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d --build
```

### Daily Development

```bash
# Start infrastructure (PostgreSQL + Redis)
pnpm infra:up

# Run API in development mode
pnpm nx serve api

# Run Worker in development mode
pnpm nx serve worker

# Run Web in development mode
pnpm nx serve web

# Or run everything in Docker
docker compose -f infra/docker-compose.yml up -d --build
```

### Making Schema Changes

```bash
# Create a migration
pnpm prisma migrate dev --name add-feature --schema prisma/schema.prisma

# Rebuild Docker images to include migration
docker compose -f infra/docker-compose.yml up -d --build
```

### Committing Changes

```bash
# Lint all projects
pnpm nx run-many -t lint

# Test all projects
pnpm nx run-many -t test

# Build all projects
pnpm nx run-many -t build
```

---

## Repository Status

- **Docker Foundation:** ✅ Fully verified (5 containers, healthchecks, DNS networking)
- **Prisma:** ✅ Client generation + migrations working in Docker
- **API:** ✅ Health + root endpoints verified
- **Web:** ✅ Next.js production build serving on port 3001
- **Worker:** ✅ Connected to Redis + PostgreSQL
- **Inter-service Communication:** ✅ All Docker DNS connections verified
- **Environment Config:** ✅ Zod-validated, separate dev/Docker/production configs

---

## License

MIT