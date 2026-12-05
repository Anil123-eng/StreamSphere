import { Queue, Worker, QueueEvents } from 'bullmq';
import { config } from '../config';
import { logger } from './logger';
import { prisma, JobStatus } from '@streamsphere/db';
import { transcoding } from '../integrations/transcoding';

export const QUEUE_NAME = 'processing-jobs';

let _queue: Queue | null = null;
let _queueEvents: QueueEvents | null = null;

function queue(): Queue {
  if (!_queue) {
    _queue = new Queue(QUEUE_NAME, {
      connection: { url: config.redisUrl },
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    });
  }
  return _queue;
}

function queueEventsInstance(): QueueEvents {
  if (!_queueEvents) {
    _queueEvents = new QueueEvents(QUEUE_NAME, {
      connection: { url: config.redisUrl },
    });
  }
  return _queueEvents;
}

/**
 * Enqueue a processing job. Idempotent: the ProcessingJob record is the source
 * of truth; the queue job carries the idempotencyKey so retries never duplicate
 * work in the downstream processing service.
 */
export async function enqueueProcessingJob(input: {
  assetId: string;
  idempotencyKey: string;
  type: string;
}) {
  await queue().add(
    input.idempotencyKey,
    { ...input },
    { jobId: input.idempotencyKey },
  );
}

/**
 * Start the BullMQ worker. Picks up queued jobs, calls the FastAPI processing
 * service, and updates the ProcessingJob record in PostgreSQL.
 */
export async function startProcessingWorker() {
  const events = queueEventsInstance();

  new Worker(
    QUEUE_NAME,
    async (job) => {
      const { idempotencyKey, assetId, type } = job.data as {
        idempotencyKey: string;
        assetId: string;
        type: string;
      };

      // Mark RUNNING in PostgreSQL.
      const existing = await prisma.processingJob.findFirst({
        where: { idempotencyKey },
      });
      if (existing) {
        await prisma.processingJob.update({
          where: { id: existing.id },
          data: { status: JobStatus.RUNNING, startedAt: new Date() },
        });
      }

      let jobStatus: JobStatus = JobStatus.SUCCEEDED;
      let error: string | null = null;
      try {
        const result = await transcoding.submitJob({
          assetId,
          idempotencyKey,
          type,
        });
        logger.info({ jobId: job.id, status: result.status }, 'processing job completed');
      } catch (exc) {
        jobStatus = JobStatus.FAILED;
        error = exc instanceof Error ? exc.message : String(exc);
        logger.error({ jobId: job.id, error }, 'processing job failed');
      }

      // Record terminal state in PostgreSQL.
      if (existing) {
        await prisma.processingJob.update({
          where: { id: existing.id },
          data: {
            status: jobStatus,
            finishedAt: new Date(),
            error,
            attempts: (existing.attempts ?? 0) + 1,
          },
        });
      }
    },
    { connection: { url: config.redisUrl } },
  );

  events.on('completed', ({ jobId }) => {
    logger.info({ jobId }, 'queue job completed');
  });
  events.on('failed', ({ jobId, failedReason }) => {
    logger.error({ jobId, failedReason }, 'queue job failed');
  });

  logger.info({ queue: QUEUE_NAME }, 'processing worker started');
}

/**
 * Gracefully shutdown the queue and worker connections.
 */
export async function shutdownProcessingQueue() {
  if (_queue) {
    await _queue.close();
    _queue = null;
  }
  if (_queueEvents) {
    await _queueEvents.close();
    _queueEvents = null;
  }
  logger.info({ queue: QUEUE_NAME }, 'processing queue shutdown');
}
