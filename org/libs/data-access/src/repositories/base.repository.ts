import { createTenantIsolatedClient } from '../prisma/tenant-extension';

export abstract class BaseTenantRepository {
  protected readonly tenantDb: ReturnType<typeof createTenantIsolatedClient>;

  constructor(tenantId: string) {
    this.tenantDb = createTenantIsolatedClient(tenantId);
  }
}
