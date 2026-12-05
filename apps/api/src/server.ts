import { createApp } from './app';
import { config } from './config';
import { logger } from './lib/logger';
import { startProcessingWorker, shutdownProcessingQueue } from './lib/bullmq';

const app = createApp();

const server = app.listen(config.port, () => {
  logger.info(`StreamSphere API listening on :${config.port} (${config.env})`);

  // Start the BullMQ background job worker (non-fatal if Redis is unavailable;
  // jobs remain QUEUED in PostgreSQL and can be processed once Redis is up).
  startProcessingWorker().catch((exc) => {
    logger.warn({ error: exc.message }, 'processing worker deferred start');
  });
});

// Graceful shutdown (Observability / Reliability NFR).
function shutdown(signal: string) {
  logger.info({ signal }, 'shutting down');
  server.close(async () => {
    try {
      await shutdownProcessingQueue();
    } catch {
      // best effort
    }
    try {
      const { prisma } = await import('@streamsphere/db');
      await prisma.$disconnect();
    } finally {
      process.exit(0);
    }
  });
  // Force-exit if connections do not drain in time.
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
