import { Prisma } from '@prisma/client';
import { prisma } from './client';
import { getTenantId } from '../context/request-context';

const TENANT_FIELD: Record<string, string> = {
  tenantUser: 'tenantId',
  invite: 'tenantId',
  session: 'tenantId',
  auditLog: 'tenantId',
  integration: 'tenantId',
  githubInstallation: 'tenantId',
};

type ArgsWithWhere = { where?: Record<string, unknown> };
type ArgsWithData = { data?: Record<string, unknown> };
type ArgsWithUpsert = { create?: Record<string, unknown>; update?: Record<string, unknown> };

function isArgsWithWhere(args: unknown): args is ArgsWithWhere {
  return typeof args === 'object' && args !== null;
}

function isArgsWithData(args: unknown): args is ArgsWithData {
  return typeof args === 'object' && args !== null;
}

function isArgsWithUpsert(args: unknown): args is ArgsWithUpsert {
  return typeof args === 'object' && args !== null && ('create' in args || 'update' in args);
}

function injectTenantRead<T>(model: string, args: T, tenantId: string): T {
  if (!(model in TENANT_FIELD) || !isArgsWithWhere(args)) {
    return args;
  }

  const tenantField = TENANT_FIELD[model];
  const existingWhere = args.where ?? {};

  if (existingWhere[tenantField] !== undefined) {
    return args;
  }

  return Object.assign({}, args, {
    where: Object.assign({}, existingWhere, { [tenantField]: tenantId }),
  });
}

function injectTenantWrite<T>(model: string, args: T, tenantId: string): T {
  if (!(model in TENANT_FIELD) || !isArgsWithData(args)) {
    return args;
  }

  const tenantField = TENANT_FIELD[model];
  const existingData = args.data ?? {};

  if (existingData[tenantField] !== undefined) {
    return args;
  }

  return Object.assign({}, args, {
    data: Object.assign({}, existingData, { [tenantField]: tenantId }),
  });
}

export function createTenantIsolatedClient(tenantId?: string) {
  return prisma.$extends(
    Prisma.defineExtension({
      name: 'tenant-isolation',
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            if (!model || !(model in TENANT_FIELD)) {
              return query(args);
            }

            const activeTenantId = tenantId ?? getTenantId();
            let finalArgs = args;

            const readOps = [
              'findUnique',
              'findUniqueOrThrow',
              'findFirst',
              'findFirstOrThrow',
              'findMany',
              'count',
              'aggregate',
              'groupBy',
              'update',
              'updateMany',
              'delete',
              'deleteMany',
              'upsert',
            ];
            if (readOps.includes(operation)) {
              finalArgs = injectTenantRead(model, finalArgs, activeTenantId);
            }

            const writeOps = ['create', 'createMany', 'update', 'updateMany', 'upsert'];
            if (writeOps.includes(operation)) {
              finalArgs = injectTenantWrite(model, finalArgs, activeTenantId);

              if (operation === 'upsert' && isArgsWithUpsert(finalArgs)) {
                const tenantField = TENANT_FIELD[model];
                const createData = finalArgs.create;
                const updateData = finalArgs.update;

                let newCreate = createData;
                let newUpdate = updateData;

                if (createData && !(tenantField in createData)) {
                  newCreate = Object.assign({}, createData, { [tenantField]: activeTenantId });
                }
                if (updateData && !(tenantField in updateData)) {
                  newUpdate = Object.assign({}, updateData, { [tenantField]: activeTenantId });
                }

                finalArgs = Object.assign({}, finalArgs, {
                  create: newCreate,
                  update: newUpdate,
                });
              }
            }

            return (query as (args: unknown) => Prisma.PrismaPromise<unknown>)(finalArgs);
          },
        },
      },
    }),
  );
}