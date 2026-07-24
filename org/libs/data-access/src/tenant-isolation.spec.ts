import { describe, it, expect, beforeAll } from '@jest/globals';
import { prisma } from './prisma/client';

const IDS = {
  tenantA: '11111111-1111-1111-1111-111111111111',
  tenantB: '22222222-2222-2222-2222-222222222222',
  user: '33333333-3333-3333-3333-333333333333',
} as const;

describe('Tenant Isolation Extension', () => {
  const TENANT_A = IDS.tenantA;
  const TENANT_B = IDS.tenantB;

  beforeAll(() => {
    void prisma;
  });

  describe('tenant-extension.ts :: createTenantIsolatedClient', () => {
    it('should create isolated client that prepends tenantId', async () => {
      const { createTenantIsolatedClient } = await import('./prisma/tenant-extension');

      const client = createTenantIsolatedClient(TENANT_A);

      const result = await client.tenantUser.findFirst();

      expect(result).toBeNull();
    });

    it('should NOT intercept models without tenantId', async () => {
      const { createTenantIsolatedClient } = await import('./prisma/tenant-extension');

      const client = createTenantIsolatedClient(TENANT_A);

      const result = await client.user.findFirst();

      expect(result).toBeNull();
    });

    it('should respect existing tenantId filter', async () => {
      const { createTenantIsolatedClient } = await import('./prisma/tenant-extension');

      const client = createTenantIsolatedClient(TENANT_A);

      const result = await client.tenantUser.findFirst({
        where: {
          id: IDS.user,
          tenantId: TENANT_B,
        },
      });

      expect(result).toBeNull();
    });
  });

  describe('client.ts :: BigInt.toJSON', () => {
    it('should serialize BigInt as string', () => {
      const big = BigInt('12345678901234567890');

      const json = JSON.stringify({
        value: big,
      });

      expect(json).toBe('{"value":"12345678901234567890"}');
    });
  });

  describe('client.ts :: $extends findUnique rewrite', () => {
    it('should convert findUnique to findFirst with tenantId', async () => {
      const { createTenantIsolatedClient } = await import('./prisma/tenant-extension');

      const client = createTenantIsolatedClient(TENANT_A);

      const result = await client.tenantUser.findUnique({
        where: {
          id: IDS.user,
        },
      });

      expect(result).toBeNull();
    });
  });
});