import { Worker } from 'bullmq';
import { workerConnection } from './redis.js';

new Worker(
  'test-queue',
  async (job) => {
    console.log(job.data);
  },
  {
    connection: workerConnection,
  }
);