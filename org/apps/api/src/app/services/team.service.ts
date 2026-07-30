import type { PrismaClient } from '@pulseops/data-access/prisma';
import { AppError } from '../utils/errors';

export class TeamService {
  constructor(private prisma: PrismaClient) {}

  async createTeam(organizationId: string, name: string) {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      throw new AppError('VALIDATION_ERROR', 'Team name must be at least 2 characters');
    }

    const existing = await this.prisma.team.findUnique({
      where: {
        organizationId_name: { organizationId, name: trimmed },
      },
    });

    if (existing) {
      throw new AppError('CONFLICT', 'A team with this name already exists');
    }

    const team = await this.prisma.team.create({
      data: {
        organizationId,
        name: trimmed,
      },
    });

    return team;
  }

  async listTeams(organizationId: string) {
    return this.prisma.team.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { members: true },
        },
      },
    });
  }

  async getTeam(id: string, organizationId: string) {
    const team = await this.prisma.team.findUnique({
      where: { id },
      include: {
        _count: {
          select: { members: true },
        },
      },
    });

    if (!team || team.organizationId !== organizationId) {
      throw new AppError('NOT_FOUND', 'Team not found');
    }

    return team;
  }

  async deleteTeam(id: string, organizationId: string) {
    const team = await this.prisma.team.findUnique({
      where: { id },
      include: { _count: { select: { members: true } } },
    });

    if (!team || team.organizationId !== organizationId) {
      throw new AppError('NOT_FOUND', 'Team not found');
    }

    // Prevent deleting the Default team (defense-in-depth)
    if (team.name === 'Default') {
      throw new AppError(
        'VALIDATION_ERROR',
        `The 'Default' team cannot be deleted`
      );
    }

    if (team._count.members > 0) {
      throw new AppError(
        'CONFLICT',
        `Cannot delete team '${team.name}' — it has ${team._count.members} member(s). Reassign or remove them first.`
      );
    }

    await this.prisma.team.delete({ where: { id } });

    return { deleted: true };
  }
}
