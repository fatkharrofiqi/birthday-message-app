import { Queue } from 'bullmq';
import { env } from '@/config/env';
import { createRedisConnection } from '@/config/redis';
import { birthdayService } from '@/services/birthdayService';

/**
 * BullMQ Queue for birthday messages
 * Shared between scheduler (producer) and workers (consumer)
 */
const birthdayQueue = new Queue('birthday-queue', {
  connection: createRedisConnection(),
});

export class SchedulerService {
  /**
   * Start the birthday message scheduler (Producer)
   */
  async start(): Promise<void> {
    // Set up a repeatable job that runs every N milliseconds
    await birthdayQueue.upsertJobScheduler(
      'birthday-scheduler-job',
      {
        every: env.SCHEDULER_INTERVAL_MS, // Interval in milliseconds (default: 60000 = 1 minute)
      },
      {
        name: 'schedule-birthday-messages',
        data: {},
        opts: {
          removeOnComplete: 1,
          removeOnFail: 1,
        },
      },
    );

    console.log('🎂 Birthday scheduler started - using BullMQ job schedulers');
    console.log(`🔄 Repeatable job set to run every ${env.SCHEDULER_INTERVAL_MS}ms`);
  }

  /**
   * Stop the scheduler
   */
  async stop(): Promise<void> {
    // Delete the job scheduler
    await birthdayQueue.removeJobScheduler('birthday-scheduler-job');

    console.log('Birthday scheduler stopped');
  }

  /**
   * Recovery: Queue pending messages that weren't processed
   * Called on scheduler startup
   * Delegates to birthdayService for domain logic
   */
  async runRecovery(): Promise<void> {
    await birthdayService.recoverMissedBirthdays();
  }
}

export const schedulerService = new SchedulerService();
