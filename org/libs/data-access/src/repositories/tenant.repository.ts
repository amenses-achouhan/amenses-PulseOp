import { Prisma, PrismaClient } from "@prisma/client";

type DbClient = PrismaClient | Prisma.TransactionClient;

export class TenantRepository {
  constructor(private readonly db: DbClient) {}

  findById(id: string) {
    return this.db.tenant.findUnique({
      where: { id },
    });
  }

  create(data: {
    name: string;
  }) {
    return this.db.tenant.create({
      data,
    });
  }
}