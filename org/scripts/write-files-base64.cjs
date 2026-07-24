const fs = require('fs');
const path = require('path');

const base = path.resolve(__dirname, '..');

// base64-encoded file contents to avoid formatter corruption
const files = {
  'libs/data-access/prisma/client.ts': Buffer.from(
    `import { PrismaClient } from '@prisma/client';

// ── Global BigInt serialization ──────────────────────────────────────
(BigInt.prototype as unknown as Record<string, unknown>).toJSON = function () {
  return this.toString();
};

const globalForPrisma = globalThis as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
`,
    'utf-8'
  ).toString('base64'),

  'libs/data-access/prisma/tenant-extension.ts': Buffer.from(
    `import { PrismaClient } from '@prisma/client';

export type TenantModel = 'tenantUsers' | 'invites' | 'sessions' | 'auditLogs' | 'integrations' | 'githubInstallations';

const TENANT_FIELD: Record<TenantModel, string> = {
  tenantUsers: 'tenantId',
  invites: 'tenantId',
  sessions: 'tenantId',
  auditLogs: 'tenantId',
  integrations: 'tenantId',
  githubInstallations: 'tenantId',
};

export function createTenantIsolatedClient(tenantId: string) {
  return prisma.$extends({
    query: {
      $allModels: {
        async findUnique({ model, args, query }) {
          const modelName = model as unknown as TenantModel;
          if (!(modelName in TENANT_FIELD)) {
            return query(args);
          }

          const field = TENANT_FIELD[modelName];
          const existingWhere = (args as any).where ?? {};

          if (existingWhere[field] !== undefined) {
            return query(args);
          }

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

export { prisma } from './client';
`,
    'utf-8'
  ).toString('base64'),

  'libs/data-access/repositories/base.repository.ts': Buffer.from(
    `import { createTenantIsolatedClient } from '../prisma/tenant-extension';

export abstract class BaseTenantRepository {
  protected readonly tenantDb: ReturnType<typeof createTenantIsolatedClient>;

  constructor(tenantId: string) {
    this.tenantDb = createTenantIsolatedClient(tenantId);
  }
}
`,
    'utf-8'
  ).toString('base64'),

  'libs/data-access/repositories/integration.repository.ts': Buffer.from(
    `import { BaseTenantRepository } from './base.repository';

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
`,
    'utf-8'
  ).toString('base64'),

  'libs/data-access/repositories/user.repository.ts': Buffer.from(
    `import { prisma } from '../prisma/client';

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
`,
    'utf-8'
  ).toString('base64'),

  'libs/data-access/prisma/index.ts': Buffer.from(
    `export { prisma } from './client';
export { createTenantIsolatedClient } from './tenant-extension';
`,
    'utf-8'
  ).toString('base64'),
};

for (const [filePath, b64] of Object.entries(files)) {
  const fullPath = path.join(base, filePath);
  fs.writeFileSync(fullPath, Buffer.from(b64, 'base64'), 'utf-8');
  console.log('✓', filePath);
}

console.log('\nAll files written successfully.');