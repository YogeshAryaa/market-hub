import http from 'node:http';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';
import { initRealtime } from './services/realtime.js';
import { initQueue, closeQueue } from './queues/index.js';
import { processMessage, recoverOnStartup } from './services/campaigns/sender.js';
import { startScheduler } from './jobs/scheduler.js';

async function main() {
  await connectDb();
  await Promise.all([import('./models/Message.js'), import('./models/Contact.js'), import('./models/Campaign.js')]).then((ms) => Promise.all(ms.map((m) => Object.values(m)[0].init?.())));
  await initQueue(processMessage);
  const server = http.createServer(createApp());
  initRealtime(server);
  server.listen(env.port, () => logger.info(`MarketingHub API listening on :${env.port}  (docs: /api/docs, health: /health)`));
  let stopScheduler = () => {};
  if (env.runWorker) {
    logger.info(await recoverOnStartup());
    stopScheduler = startScheduler();
  }
  const shutdown = async (sig) => {
    logger.info(`${sig} received, shutting down`);
    stopScheduler(); server.close(); await closeQueue().catch(() => {}); await mongoose.disconnect().catch(() => {}); process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM')); process.on('SIGINT', () => shutdown('SIGINT'));
}
main().catch((e) => { logger.error({ err: e.message }, 'Failed to start. Is MongoDB reachable? Check MONGODB_URI in backend/.env'); process.exit(1); });
