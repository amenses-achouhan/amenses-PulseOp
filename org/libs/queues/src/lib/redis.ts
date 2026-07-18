// libs/queues/src/lib/redis.ts

import IORedis from 'ioredis';

export const producerConnection = new IORedis(process.env.REDIS_URL!);

export const workerConnection = new IORedis(process.env.REDIS_URL!, {
  maxRetriesPerRequest: null,
});