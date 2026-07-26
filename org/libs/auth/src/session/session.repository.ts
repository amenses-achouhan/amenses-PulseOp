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
