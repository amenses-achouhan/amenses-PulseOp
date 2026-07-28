import { Prisma, PrismaClient, InviteStatus, Role } from "@prisma/client";

type DbClient = PrismaClient | Prisma.TransactionClient;

export class InviteRepository {
  constructor(private readonly db: DbClient) {}

  findByTenantAndEmail(tenantId: string, email: string) {
    return this.db.invite.findUnique({
      where: {
        tenantId_email: {
          tenantId,
          email,
        },
      },
    });
  }

  create(data: {
    email: string;
    tenantId: string;
    role: Role;
    status?: InviteStatus;
  }) {
    return this.db.invite.create({
      data: {
        ...data,
        status: data.status ?? InviteStatus.PENDING,
      },
    });
  }
}