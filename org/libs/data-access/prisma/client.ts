// import { PrismaClient } from './generated/index.js';

// // Singleton pattern — one shared client per process
// const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

// export const prisma: PrismaClient =
//   globalForPrisma.prisma ?? new PrismaClient({ log: ['warn', 'error'] });

// if (process.env['NODE_ENV'] !== 'production') {
//   globalForPrisma.prisma = prisma;
// }


import { PrismaClient } from '@prisma/client';
//  import { PrismaClient } from './generated/index.js';

const globalForPrisma = globalThis as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}