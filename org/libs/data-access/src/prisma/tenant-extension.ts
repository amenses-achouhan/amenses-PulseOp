import { prisma } from './client';

const TENANT_FIELD: Record<string, string> = {
  tenantUser: 'tenantId',
  invite: 'tenantId',
  session: 'tenantId',
  auditLog: 'tenantId',
  integration: 'tenantId',
  githubInstallation: 'tenantId',
};

function injectTenant(
  model: string,
  args: Record<string, any> = {},
  tenantId: string
) {
  // Skip models that are not tenant scoped
  if (!(model in TENANT_FIELD)) {
    return args;
  }

  const tenantField = TENANT_FIELD[model];
  const where = args.where ?? {};

  // Respect an explicitly supplied tenantId
  if (where[tenantField] !== undefined) {
    return args;
  }

  return {
    ...args,
    where: {
      AND: [
        where,
        {
          [tenantField]: tenantId,
        },
      ],
    },
  };
}

export function createTenantIsolatedClient(tenantId: string) {
  if (!tenantId?.trim()) {
    throw new Error('Tenant ID is required.');
  }

  return prisma.$extends({
    query: {
      $allModels: {
        async findUnique({ model, args, query }) {
          return query(injectTenant(model as string, args, tenantId));
        },

        async findFirst({ model, args, query }) {
          return query(injectTenant(model as string, args, tenantId));
        },

        async findMany({ model, args, query }) {
          return query(injectTenant(model as string, args, tenantId));
        },
      },
    },
  });
}