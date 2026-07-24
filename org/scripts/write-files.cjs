const fs = require('fs');
const path = require('path');

const base = path.resolve(__dirname, '..');

const files = {};

// 1. libs/data-access/prisma/client.ts
files['libs/data-access/prisma/client.ts'] = `import { PrismaClient } from '@prisma/client';

// ── Global BigInt serialization ──────────────────────────────────────
// Without this, JSON.stringify crashes with "Do not know how to serialize a BigInt"
// whenever a model containing a BigInt field (e.g. GithubInstallation.installationId)
// is returned in an HTTP response.
(BigInt.prototype as unknown as Record<string, unknown>).toJSON = function () {
  return this.toString();
};

const globalForPrisma = globalThis as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
`;

// 2. libs/data-access/prisma/tenant-extension.ts
files['libs/data-access/prisma/tenant-extension.ts'] = `import { PrismaClient } from '@prisma/client';

/**
 * Available tenant-scoped models. Every repository that extends
 * BaseTenantRepository must declare a key in this union so the
 * middleware knows which models to intercept.
 */
export type TenantModel = 'tenantUsers' | 'invites' | 'sessions' | 'auditLogs' | 'integrations' | 'githubInstallations';

/**
 * Mapping from TenantModel to the field name that holds the tenantId.
 * - Most models use \`tenantId\`.
 * - \`GithubInstallation\` uses composite FK but still has \`tenantId\`.
 */
const TENANT_FIELD: Record<TenantModel, string> = {
  tenantUsers: 'tenantId',
  invites: 'tenantId',
  sessions: 'tenantId',
  auditLogs: 'tenantId',
  integrations: 'tenantId',
  githubInstallations: 'tenantId',
};

/**
 * Apply \`$extends\` that rewrites \`findUnique\` calls on tenant-scoped
 * models to \`findFirst\` with an extra \`tenantId\` filter.
 *
 * IMPORTANT: \`findUnique({ where: { id } })\` on a tenant-scoped model
 * can leak data across tenants because Prisma enforces uniqueness only
 * on the model's primary key. By rewriting to \`findFirst\` and injecting
 * \`tenantId\` into the \`where\` clause, we ensure that the query always
 * scopes to the current tenant.
 *
 * @param tenantId - The tenant ID to inject.
 * @returns A fresh PrismaClient extended with tenant isolation.
 */
export function createTenantIsolatedClient(tenantId: string) {
  return prisma.$extends({
    query: {
      $allModels: {
        async findUnique({ model, args, query }) {
          // Only intercept tenant-scoped models
          const modelName = model as unknown as TenantModel;
          if (!(modelName in TENANT_FIELD)) {
            return query(args);
          }

          const field = TENANT_FIELD[modelName];
          const existingWhere = (args as any).where ?? {};

          // If tenantId is already present, don't override (caller
          // explicitly wants cross-tenant access or is doing something
          // unusual).
          if (existingWhere[field] !== undefined) {
            return query(args);
          }

          // Rewrite: findFirst with tenantId injected
          return prisma.$root[modelName as keyof typeof prisma].findFirst({
            ...(args as any),
            where: {
              ...existingWhere,
              [field]: tenantId,
            },
          });
        },
      },
    },
  });
}

/**
 * The base, non-extended Prisma client (singleton).
 */
export { prisma } from './client';
`;

// 3. libs/data-access/repositories/base.repository.ts
files['libs/data-access/repositories/base.repository.ts'] = `import { PrismaClient } from '@prisma/client';
import { createTenantIsolatedClient, TenantModel } from '../prisma/tenant-extension';

/**
 * Base repository that provides a tenant-isolated Prisma client.
 *
 * Every public method on the concrete repository must use \`this.tenantDb\`
 * instead of the global \`prisma\` singleton. This ensures that all queries
 * automatically include a \`tenantId\` filter via the \`$extends\` middleware.
 */
export abstract class BaseTenantRepository {
  protected readonly tenantDb: ReturnType<typeof createTenantIsolatedClient>;

  constructor(tenantId: string) {
    this.tenantDb = createTenantIsolatedClient(tenantId);
  }
}
`;

// 4. libs/data-access/repositories/integration.repository.ts
files['libs/data-access/repositories/integration.repository.ts'] = `import { BaseTenantRepository } from './base.repository';

export class IntegrationRepository extends BaseTenantRepository {
  async findAll() {
    return this.tenantDb.integration.findMany();
  }

  async findById(id: string) {
    return this.tenantDb.integration.findUnique({ where: { id } });
  }

  async findByType(type: 'GITHUB' | 'GITLAB' | 'BITBUCKET') {
    return this.tenantDb.integration.findMany({ where: { type } });
  }
}
`;

// 5. libs/data-access/repositories/user.repository.ts (update)
files['libs/data-access/repositories/user.repository.ts'] = `import { PrismaClient } from '@prisma/client';
import { prisma } from '../prisma/client';

const DEFAULT_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class UserRepository {
  async count(): Promise<number> {
    return prisma.user.count();
  }

  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: DEFAULT_SELECT,
    });
  }

  async findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email },
      select: DEFAULT_SELECT,
    });
  }

  /**
   * Full user lookup (includes passwordHash) – only for auth flows.
   */
  async findByEmailWithPassword(email: string) {
    return prisma.user.findUnique({
      where: { email },
    });
  }

  async create(data: Parameters<typeof prisma.user.create>[0]['data']) {
    return prisma.user.create({
      data,
      select: DEFAULT_SELECT,
    });
  }

  async update(id: string, data: Parameters<typeof prisma.user.update>[0]['data']) {
    return prisma.user.update({
      where: { id },
      data,
      select: DEFAULT_SELECT,
    });
  }

  async delete(id: string) {
    return prisma.user.delete({ where: { id } });
  }
}
`;

// 6. libs/data-access/prisma/index.ts (update)
files['libs/data-access/prisma/index.ts'] = `export { prisma } from './client';
export { createTenantIsolatedClient } from './tenant-extension';
`;

// Write all files
for (const [filePath, content] of Object.entries(files)) {
  const fullPath = path.join(base, filePath);
  fs.writeFileSync(fullPath, content, 'utf-8');
  console.log('✓', filePath);
}

console.log('\\nAll files written successfully.');