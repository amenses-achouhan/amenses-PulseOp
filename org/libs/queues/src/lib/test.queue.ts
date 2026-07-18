import { Queue } from 'bullmq';
import { producerConnection } from './redis';

export const testQueue = new Queue('test-queue', {
  connection: producerConnection,
});