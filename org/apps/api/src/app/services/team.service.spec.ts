import { TeamService } from './team.service';
import { AppError } from '../utils/errors';

// ---------------------------------------------------------------------------
// Helper: create a minimal mock PrismaClient with just the team model
// ---------------------------------------------------------------------------
function createMockPrisma() {
  return {
    team: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('TeamService', () => {
  let service: TeamService;
  let mockPrisma: ReturnType<typeof createMockPrisma>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma = createMockPrisma();
    service = new TeamService(mockPrisma as any);
  });

  // -------------------------------------------------------------------------
  // createTeam
  // -------------------------------------------------------------------------
  describe('createTeam()', () => {
    it('creates team with valid name', async () => {
      mockPrisma.team.findUnique.mockResolvedValue(null);
      mockPrisma.team.create.mockResolvedValue({
        id: 'team-1',
        organizationId: 'org-1',
        name: 'Engineering',
      });

      const team = await service.createTeam('org-1', 'Engineering');

      expect(team).toEqual({
        id: 'team-1',
        organizationId: 'org-1',
        name: 'Engineering',
      });
      expect(mockPrisma.team.findUnique).toHaveBeenCalledWith({
        where: { organizationId_name: { organizationId: 'org-1', name: 'Engineering' } },
      });
    });

    it('rejects team name shorter than 2 characters', async () => {
      await expect(service.createTeam('org-1', 'A')).rejects.toThrow(AppError);
      await expect(service.createTeam('org-1', 'A')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('rejects duplicate team name', async () => {
      mockPrisma.team.findUnique.mockResolvedValue({
        id: 'team-1',
        organizationId: 'org-1',
        name: 'Engineering',
      });

      await expect(service.createTeam('org-1', 'Engineering')).rejects.toMatchObject({
        code: 'CONFLICT',
      });
    });
  });

  // -------------------------------------------------------------------------
  // listTeams
  // -------------------------------------------------------------------------
  describe('listTeams()', () => {
    it('lists teams with member count', async () => {
      const teams = [
        { id: 'team-1', name: 'Engineering', _count: { members: 5 } },
        { id: 'team-2', name: 'Marketing', _count: { members: 3 } },
      ];
      mockPrisma.team.findMany.mockResolvedValue(teams);

      const result = await service.listTeams('org-1');

      expect(result).toEqual(teams);
      expect(mockPrisma.team.findMany).toHaveBeenCalledWith({
        where: { organizationId: 'org-1' },
        orderBy: { name: 'asc' },
        include: { _count: { select: { members: true } } },
      });
    });

    it('returns empty array when no teams exist', async () => {
      mockPrisma.team.findMany.mockResolvedValue([]);

      const result = await service.listTeams('org-1');

      expect(result).toEqual([]);
    });
  });

  // -------------------------------------------------------------------------
  // getTeam
  // -------------------------------------------------------------------------
  describe('getTeam()', () => {
    it('gets team by id with member count', async () => {
      const team = {
        id: 'team-1',
        organizationId: 'org-1',
        name: 'Engineering',
        _count: { members: 5 },
      };
      mockPrisma.team.findUnique.mockResolvedValue(team);

      const result = await service.getTeam('team-1', 'org-1');

      expect(result).toEqual(team);
    });

    it('throws NOT_FOUND for non-existent team', async () => {
      mockPrisma.team.findUnique.mockResolvedValue(null);

      await expect(service.getTeam('team-1', 'org-1')).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });

    it('throws NOT_FOUND for cross-organization access', async () => {
      mockPrisma.team.findUnique.mockResolvedValue({
        id: 'team-1',
        organizationId: 'org-2',
        name: 'Engineering',
      });

      await expect(service.getTeam('team-1', 'org-1')).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });
  });

  // -------------------------------------------------------------------------
  // deleteTeam
  // -------------------------------------------------------------------------
  describe('deleteTeam()', () => {
    it('deletes team with no members', async () => {
      mockPrisma.team.findUnique.mockResolvedValue({
        id: 'team-1',
        organizationId: 'org-1',
        name: 'Engineering',
        _count: { members: 0 },
      });
      mockPrisma.team.delete.mockResolvedValue({ id: 'team-1' });

      const result = await service.deleteTeam('team-1', 'org-1');

      expect(result).toEqual({ deleted: true });
      expect(mockPrisma.team.delete).toHaveBeenCalledWith({ where: { id: 'team-1' } });
    });

    it('rejects deleting the Default team', async () => {
      mockPrisma.team.findUnique.mockResolvedValue({
        id: 'team-default',
        organizationId: 'org-1',
        name: 'Default',
        _count: { members: 0 },
      });

      await expect(service.deleteTeam('team-default', 'org-1')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('rejects deleting a team that has members', async () => {
      mockPrisma.team.findUnique.mockResolvedValue({
        id: 'team-1',
        organizationId: 'org-1',
        name: 'Engineering',
        _count: { members: 3 },
      });

      await expect(service.deleteTeam('team-1', 'org-1')).rejects.toMatchObject({
        code: 'CONFLICT',
      });
    });

    it('throws NOT_FOUND for non-existent team', async () => {
      mockPrisma.team.findUnique.mockResolvedValue(null);

      await expect(service.deleteTeam('team-1', 'org-1')).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });
  });
});
