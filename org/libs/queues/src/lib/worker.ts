import { Worker } from 'bullmq';
import { workerConnection } from '@pulseops/queues';

new Worker(
  'test-queue',
  async (job) => {
    console.log(job.data);
  },
  {
    connection: workerConnection,
  }
);