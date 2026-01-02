import { type Job, Worker } from 'bullmq';
import { env } from '@/config/env';
import { createRedisConnection } from '@/config/redis';
import { birthdayService } from '@/services/birthdayService';

/**
 * BullMQ Worker Service
 * Processes birthday messages from the queue
 *
 * Can be scaled horizontally - multiple worker instances can run
 * simultaneously, as BullMQ handles job distribution and prevents
 * duplicate processing through atomic job claiming.
 */
class WorkerService {
  private worker: Worker | null = null;

  /**
   * Initialize and start the worker
   */
  async start(): Promise<void> {
    if (this.worker) {
      console.log('Worker already running');
      return;
    }

    const connection = createRedisConnection();

    // Create worker with configuration
    this.worker = new Worker('birthday-queue', this.processJob.bind(this), {
      connection,
      concurrency: env.WORKER_CONCURRENCY,
      limiter: {
        max: 100,
        duration: 1000,
      },
    });

    // Worker event listeners
    this.worker.on('completed', (job: Job) => {
      if (job.name === 'schedule-birthday-messages') {
        console.log(`✅ Job ${job.id} completed (scheduler tick)`);
      } else {
        console.log(`✅ Job ${job.id} completed for user ${job.data.userId}`);
      }
    });

    this.worker.on('failed', (job: Job | undefined, err: Error) => {
      if (job?.name === 'schedule-birthday-messages') {
        console.error(`❌ Job ${job?.id} failed (scheduler tick):`, err.message);
      } else {
        const userId = job?.data.userId || 'unknown';
        console.error(`❌ Job ${job?.id} failed for user ${userId}:`, err.message);
      }
    });

    this.worker.on('error', (err: Error) => {
      console.error('Worker error:', err);
    });

    console.log(`👷 Birthday worker started (concurrency: ${env.WORKER_CONCURRENCY})`);
  }

  /**
   * Stop the worker gracefully
   */
  async stop(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
      this.worker = null;
      console.log('Worker stopped');
    }
  }

  /**
   * Process a single job (BullMQ wrapper)
   * Delegates actual logic to birthdayService for better separation of concerns
   *
   * Job types:
   * - 'send-birthday-message': Sends birthday message to a user
   * - 'schedule-birthday-messages': Triggers scheduling of new birthday jobs
   */
  private async processJob(job: Job): Promise<void> {
    const { userId, queueRecordId } = job.data;

    // Handle scheduler job
    if (job.name === 'schedule-birthday-messages') {
      console.log(`🔧 Worker processing scheduler tick (job: ${job.id})`);
      await birthdayService.scheduleBirthdayMessages();
      return;
    }

    // Handle birthday message job
    console.log(
      `🔧 Processing job ${job.id} for user ${userId} (queueRecordId: ${queueRecordId || 'N/A'})`,
    );

    // Delegate to birthdayService (domain logic)
    // Pass queueRecordId for precise database updates
    await birthdayService.processBirthdayJobForUser(userId, queueRecordId);
  }
}

export const workerService = new WorkerService();
