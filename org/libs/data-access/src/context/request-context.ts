import { AsyncLocalStorage } from 'async_hooks';

export interface RequestContext {
  tenantId: string;
  userId: string;
  sessionId: string;
  role: 'OWNER' | 'MAINTAINER' | 'DEVELOPER' | 'VIEWER';
  correlationId: string;
}

export const requestContextStorage = new AsyncLocalStorage<RequestContext>();

export function getCurrentContext(): RequestContext | undefined {
  return requestContextStorage.getStore();
}

export function getTenantId(): string {
  const cxt = getCurrentContext();
  if (!cxt?.tenantId) {
    throw new TenantContextMissingException(
      'No active tenant context found. Ensure the operation is wrapped in runWithContext().',
    );
  }
  return cxt.tenantId;
}

export function runWithContext<T>(
  context: RequestContext,
  callback: () => T | Promise<T>,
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

export class TenantContextMissingException extends Error {
  override readonly name = 'TenantContextMissingException';

  constructor(message?: string) {
    super(message ?? 'Tenant context is missing from the current execution scope.');
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
