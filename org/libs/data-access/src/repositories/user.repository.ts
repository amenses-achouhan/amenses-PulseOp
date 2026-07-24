import { prisma } from '../prisma/client';

const DEFAULT_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class UserRepository {
  async count(): Promise<number> {
    return prisma.user.count();
  }

  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: DEFAULT_SELECT,
    });
  }

  async findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email },
      select: DEFAULT_SELECT,
    });
  }

  /**
   * Full user lookup (includes passwordHash) - only for auth flows.
   */
  async findByEmailWithPassword(email: string) {
    return prisma.user.findUnique({
      where: { email },
    });
  }

  async create(data: Parameters<typeof prisma.user.create>[0]['data']) {
    return prisma.user.create({
      data,
      select: DEFAULT_SELECT,
    });
  }

  async update(id: string, data: Parameters<typeof prisma.user.update>[0]['data']) {
    return prisma.user.update({
      where: { id },
      data,
      select: DEFAULT_SELECT,
    });
  }

  async delete(id: string) {
    return prisma.user.delete({ where: { id } });
  }
}
