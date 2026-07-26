import { prisma } from '../prisma/client';

export interface SessionData {
  id: string;
  userId: string;
  tenantId: string;
  token: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: Date;
}

export interface ISessionRepository {
  create(data: SessionData): Promise<void>;
  findById(sessionId: string): Promise<SessionData | null>;
  update(sessionId: string, data: Partial<SessionData>): Promise<void>;
  delete(sessionId: string): Promise<void>;
  deleteManyByUserId(userId: string): Promise<void>;
}

export class SessionRepository implements ISessionRepository {
  async create(data: SessionData): Promise<void> {
    await prisma.session.create({ data });
  }

  async findById(sessionId: string): Promise<SessionData | null> {
    const row = await prisma.session.findUnique({
      where: { id: sessionId },
    });
    if (!row) return null;

    return {
      id: row.id,
      userId: row.userId,
      tenantId: row.tenantId,
      token: row.token,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      expiresAt: row.expiresAt,
    };
  }

  async update(sessionId: string, data: Partial<SessionData>): Promise<void> {
    const updateData: Record<string, unknown> = {};
    if (data.token !== undefined) updateData.token = data.token;
    if (data.expiresAt !== undefined) updateData.expiresAt = data.expiresAt;

    await prisma.session.update({
      where: { id: sessionId },
      data: updateData,
    });
  }

  async delete(sessionId: string): Promise<void> {
    await prisma.session.delete({ where: { id: sessionId } }).catch(() => {
      // Ignore not found
    });
  }

  async deleteManyByUserId(userId: string): Promise<void> {
    await prisma.session.deleteMany({ where: { userId } });
  }
}