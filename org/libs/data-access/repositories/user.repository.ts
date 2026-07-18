import { prisma } from "../prisma";

export class UserRepository {
  findAll() {
    return prisma.user.findMany();
  }

  create(data: {
    email: string;
    name?: string;
  }) {
    return prisma.user.create({
      data,
    });
  }
}