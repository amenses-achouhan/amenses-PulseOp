import Fastify, { FastifyInstance } from 'fastify';
import { app } from './app';

// Mock Prisma client
jest.mock('@prisma/client', () => {
  const mPrisma = {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
  };
  return {
    PrismaClient: jest.fn().mockImplementation(() => mPrisma),
  };
});

// Mock @pulseops/data-access fully
jest.mock('@pulseops/data-access', () => ({
  prisma: {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
  },
  db: {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
  },
  SessionRepository: jest.fn().mockImplementation(() => ({
    create: jest.fn().mockResolvedValue(undefined),
    findById: jest.fn().mockResolvedValue(null),
    update: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    deleteManyByUserId: jest.fn().mockResolvedValue(undefined),
  })),
  SessionData: {},
}));

describe('GET /', () => {
  let server: FastifyInstance;

  // Initialize server ONCE for test suite
  beforeAll(async () => {
    server = Fastify({ logger: false });

    if (!server.hasDecorator('prisma')) {
      server.decorate('prisma', {
        $connect: jest.fn().mockResolvedValue(undefined),
        $disconnect: jest.fn().mockResolvedValue(undefined),
        $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
      });
    }

    if (!server.hasDecorator('db')) {
      server.decorate('db', {
        $connect: jest.fn().mockResolvedValue(undefined),
        $disconnect: jest.fn().mockResolvedValue(undefined),
        $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
      });
    }

    await server.register(app);
    await server.ready();
  });

  // Close server ONCE after all tests complete
  afterAll(async () => {
    if (server) {
      await server.close();
    }
  });

  it('should respond with API status and database health', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/',
    });

    expect(response.statusCode).toBe(200);
    // Matches actual payload returned by endpoint
    expect(response.json()).toEqual({
      database: 'connected',
      name: 'PulseOps API',
      status: 'running',
    });
  });
});