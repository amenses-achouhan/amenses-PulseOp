const fs = require('fs');
const path = require('path');

const BASE = path.resolve(__dirname, '..');

const files = {
  'libs/data-access/src/context/request-context.ts': `import { AsyncLocalStorage } from 'async_hooks';

// -- Types --

export interface RequestContext {
  tenantId: string;
  userId: string;
  sessionId: string;
  role: 'OWNER' | 'MAINTAINER' | 'DEVELOPER' | 'VIEWER';
  correlationId: string;
}

// -- Store --

export const requestContextStorage = new AsyncLocalStorage<RequestContext>();

// -- Helper functions --

export function getCurrentContext(): RequestContext | undefined {
  return requestContextStorage.getStore();
}

export function getTenantId(): string {
  const ctx = getCurrentContext();
  if (!ctx?.tenantId) {
    throw new TenantContextMissingException(
      'No active tenant context found. Ensure the operation is wrapped in runWithContext().'
    );
  }
  return ctx.tenantId;
}

export function runWithContext<T>(
  context: RequestContext,
  callback: () => T | Promise<T>
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    requestContextStorage.run(context, async () => {
      try {
        resolve(await callback());
      } catch (err) {
        reject(err);
      }
    });
  });
}

// -- Error types --

export class TenantContextMissingException extends Error {
  override readonly name = 'TenantContextMissingException';

  constructor(message?: string) {
    super(message ?? 'Tenant context is missing from the current execution scope.');
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
`,

  'libs/data-access/src/prisma/tenant-extension.ts': `import { prisma } from './client';
import { getCurrentContext, TenantContextMissingException } from '../context/request-context';

const TENANT_SCOPED_MODELS = new Set([
  'TenantUser',
  'Invite',
  'Session',
  'AuditLog',
  'Integration',
  'GithubInstallation',
]);

function isTenantScoped(model: string): boolean {
  return TENANT_SCOPED_MODELS.has(model);
}

function injectTenantFilter(model: string, args: Record<string, any> = {}): Record<string, any> {
  if (!isTenantScoped(model)) {
    return args;
  }

  const ctx = getCurrentContext();
  if (!ctx?.tenantId) {
    throw new TenantContextMissingException(
      \`Cannot query \${model} without an active tenant context. Wrap the operation in runWithContext().\`
    );
  }

  // Respect explicitly supplied tenantId
  if (args.where?.tenantId !== undefined) {
    return args;
  }

  return {
    ...args,
    where: {
      ...args.where,
      tenantId: ctx.tenantId,
    },
  };
}

function injectTenantData(model: string, args: Record<string, any> = {}): Record<string, any> {
  if (!isTenantScoped(model)) {
    return args;
  }

  const ctx = getCurrentContext();
  if (!ctx?.tenantId) {
    throw new TenantContextMissingException(
      \`Cannot create \${model} without an active tenant context. Wrap the operation in runWithContext().\`
    );
  }

  // Respect explicitly supplied tenantId
  if (args.data?.tenantId !== undefined) {
    return args;
  }

  return {
    ...args,
    data: {
      ...args.data,
      tenantId: ctx.tenantId,
    },
  };
}

/**
 * Extended Prisma client that uses AsyncLocalStorage to automatically
 * inject tenantId filters on all tenant-scoped models.
 *
 * READS / UPDATES / DELETES: tenantId is injected into \`where\` clause
 * CREATES: tenantId is injected into \`data\` payload
 */
export const tenantExtension = prisma.$extends({
  query: {
    $allModels: {
      async findUnique({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
      async findFirst({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
      async findMany({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
      async count({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
      async aggregate({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
      async create({ model, args, query }) {
        return query(injectTenantData(model as string, args));
      },
      async createMany({ model, args, query }) {
        return query(injectTenantData(model as string, args));
      },
      async update({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
      async updateMany({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
      async upsert({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
      async delete({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
      async deleteMany({ model, args, query }) {
        return query(injectTenantFilter(model as string, args));
      },
    },
  },
});

/**
 * Legacy synchronous factory — maintained for backward compatibility.
 * Creates a per-call isolated client by wrapping the ALS-based extension
 * with a hard-coded tenantId override.
 * @deprecated Use \`runWithContext()\` + the default extended client instead.
 */
export function createTenantIsolatedClient(tenantId: string) {
  if (!tenantId?.trim()) {
    throw new Error('Tenant ID is required.');
  }

  return prisma.$extends({
    query: {
      $allModels: {
        async findUnique({ model, args, query }) {
          if (!isTenantScoped(model as string)) return query(args);
          const filtered = { ...args, where: { ...args?.where, tenantId } };
          return query(filtered);
        },
        async findFirst({ model, args, query }) {
          if (!isTenantScoped(model as string)) return query(args);
          const filtered = { ...args, where: { ...args?.where, tenantId } };
          return query(filtered);
        },
        async findMany({ model, args, query }) {
          if (!isTenantScoped(model as string)) return query(args);
          const filtered = { ...args, where: { ...args?.where, tenantId } };
          return query(filtered);
        },
      },
    },
  });
}
`,

  'libs/data-access/src/prisma/client.ts': `import { PrismaClient } from '@prisma/client';

// Global BigInt JSON serialization patch
(BigInt.prototype as unknown as Record<string, unknown>).toJSON = function () {
  return this.toString();
};

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
`,

  'libs/data-access/src/index.ts': `export { prisma } from './prisma/client';
export { createTenantIsolatedClient, tenantExtension } from './prisma/tenant-extension';
export * from './prisma/client';
export * from './prisma/tenant-extension';
export * from './repositories/base.repository';
export * from './repositories/integration.repository';
export * from './repositories/user.repository';
export * from './context/request-context';
`,
};

// Write each file
for (const [relativePath, content] of Object.entries(files)) {
  const fullPath = path.join(BASE, relativePath);
  const dir = path.dirname(fullPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(fullPath, content.trimStart(), 'utf-8');
  console.log('Written:', relativePath);
}

console.log('\\nAll data-access files written successfully.');