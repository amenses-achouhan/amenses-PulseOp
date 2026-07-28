import { Prisma, PrismaClient } from "@prisma/client";

type DbClient = PrismaClient | Prisma.TransactionClient;

export class UserRepository {
  constructor(private readonly db: DbClient) {}

  findAll() {
    return this.db.user.findMany();
  }

  findById(id: string) {
    return this.db.user.findUnique({
      where: { id },
    });
  }

  findByEmail(email: string) {
    return this.db.user.findUnique({
      where: { email },
    });
  }

  create(data: {
    email: string;
    passwordHash: string;
    name?: string;
  }) {
    return this.db.user.create({
      data,
    });
  }
}