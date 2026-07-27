import { Prisma, PrismaClient } from "@prisma/client";

type DbClient = PrismaClient | Prisma.TransactionClient;

export class TenantUserRepository {
  constructor(private readonly db: DbClient) {}

  create(data: {
    tenantId: string;
    userId: string;
    role?: "OWNER" | "ADMIN" | "MEMBER";
  }) {
    return this.db.tenantUser.create({
      data,
    });
  }

  findByUserAndTenant(userId: string, tenantId: string) {
    return this.db.tenantUser.findUnique({
      where: {
        tenantId_userId: {
          tenantId,
          userId,
        },
      },
    });
  }
}