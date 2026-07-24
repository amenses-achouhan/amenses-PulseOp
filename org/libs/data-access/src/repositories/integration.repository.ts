import { BaseTenantRepository } from './base.repository';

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
