import { prisma } from "../prisma";

export class UserRepository {
  findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
    });
  }

  create(data: {
    organizationId: string;
    email: string;
    passwordHash: string;
    name?: string | null;
  }) {
    return prisma.user.create({
      data,
    });
  }
}
