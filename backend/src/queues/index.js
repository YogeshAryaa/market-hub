// Message queue. Uses BullMQ + Redis when REDIS_URL is set; otherwise an in-process
// queue with the same semantics (retry + exponential backoff). Both are recovered from
// MongoDB on startup, so a restart never loses queued messages.
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export const MAX_ATTEMPTS = 4;
export class TempError extends Error {}
const backoff = (attempt) => 15000 * 2 ** attempt;

let mode = 'memory';
let queue = null; let worker = null; let connection = null;
let handler = async () => {};
let chain = Promise.resolve();

export const queueMode = () => mode;

export async function initQueue(processFn) {
  handler = processFn;
  if (!env.redisUrl) { logger.warn('REDIS_URL not set: using in-process queue (fine for development / small campaigns)'); return; }
  connection = new IORedis(env.redisUrl, { maxRetriesPerRequest: null });
  connection.on('error', (e) => logger.error({ err: e.message }, 'Redis error'));
  queue = new Queue('email-send', { connection, defaultJobOptions: { removeOnComplete: true, removeOnFail: false, attempts: MAX_ATTEMPTS, backoff: { type: 'exponential', delay: 15000 } } });
  if (env.runWorker) {
    worker = new Worker('email-send', async (job) => {
      await handler(job.data.messageId, job.attemptsMade, MAX_ATTEMPTS);
    }, { connection, concurrency: 1, limiter: { max: env.sendRatePerMinute, duration: 60000 } });
    worker.on('failed', (job, err) => logger.warn({ id: job?.id, err: err.message }, 'job failed (kept in failed set for inspection)'));
  }
  mode = 'bullmq';
  logger.info('BullMQ queue ready');
}

export async function enqueue(messageId, delayMs = 0) {
  const id = String(messageId);
  if (mode === 'bullmq') { await queue.add('send', { messageId: id }, { jobId: id, delay: Math.max(0, delayMs) }); return; }
  scheduleMemory(id, delayMs, 0);
}

function scheduleMemory(id, delay, attempt) {
  const t = setTimeout(() => {
    chain = chain.then(async () => {
      try { await handler(id, attempt, MAX_ATTEMPTS); }
      catch (e) {
        if (e instanceof TempError && attempt + 1 < MAX_ATTEMPTS) scheduleMemory(id, backoff(attempt), attempt + 1);
        else logger.error({ err: e.message, id }, 'in-process job failed');
      }
    });
  }, Math.max(0, delay));
  t.unref?.();
}

export async function queueStats() {
  if (mode !== 'bullmq') return { mode };
  return { mode, ...(await queue.getJobCounts('waiting', 'delayed', 'active', 'failed')) };
}
export async function closeQueue() { await worker?.close(); await queue?.close(); await connection?.quit().catch(() => {}); }
