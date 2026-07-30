import { prisma } from '../../prisma/index.js';

export class UserRepository {
  findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
    });
  }

  findByEmailInOrganization(organizationId: string, email: string) {
    return prisma.user.findUnique({
      where: {
        organizationId_email: {
          organizationId,
          email,
        },
      },
    });
  }

  create(data: {
    organizationId: string;
    email: string;
    passwordHash: string;
    name?: string | null;
  }) {
    return prisma.user.create({ data });
  }
}
