import { Queue } from 'bullmq';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/config/database';
import { env } from '@/config/env';
import { createRedisConnection } from '@/config/redis';
import { MESSAGE_STATUS, MESSAGE_TYPES, messageQueue } from '@/db/schema/messageQueue';
import type { User } from '@/db/schema/users';
import { MessageService } from '@/services/messageService';
import { BirthdayTemplate } from '@/services/templates/birthdayTemplate';
import { hasBirthdayHourPassedToday } from '@/utils/timezone';

/**
 * BullMQ Queue for birthday messages (reused for recovery)
 */
const birthdayQueue = new Queue('birthday-queue', {
  connection: createRedisConnection(),
});

/**
 * Birthday Service
 * Extends generic MessageService to handle birthday-specific logic
 *
 * This demonstrates the abstraction pattern:
 * - Common logic (scheduling, processing, recovery) is in MessageService
 * - Birthday-specific logic (SQL queries, user update handling) is here
 * - Message generation is delegated to BirthdayTemplate
 */
export class BirthdayService extends MessageService {
  constructor() {
    const template = new BirthdayTemplate();
    super(template, MESSAGE_TYPES.BIRTHDAY, 'birthday-queue');
  }

  /**
   * Get users with birthday today at the specified hour
   */
  protected async getUsersWithMessageToday(): Promise<Array<{ id: string }>> {
    // Get users whose birthday is today in their timezone
    const birthdayUsers = await db.execute<{
      id: string;
    }>(sql`
      SELECT id
      FROM users
      WHERE
        EXTRACT(MONTH FROM birthday) = EXTRACT(MONTH FROM NOW() AT TIME ZONE timezone)
        AND EXTRACT(DAY FROM birthday) = EXTRACT(DAY FROM NOW() AT TIME ZONE timezone)
        AND EXTRACT(HOUR FROM NOW() AT TIME ZONE timezone) = ${env.BIRTHDAY_HOUR}
    `);

    console.log(
      `🔍 Found ${birthdayUsers.length} user(s) with birthday today at hour ${env.BIRTHDAY_HOUR}`,
    );
    return birthdayUsers;
  }

  /**
   * Recover missed birthday messages after service downtime
   * Calls parent method for common logic
   */
  async recoverMissedBirthdays(): Promise<number> {
    return this.recoverMissedMessages();
  }

  /**
   * Schedule birthday messages
   * Calls parent method for common logic
   */
  async scheduleBirthdayMessages(): Promise<void> {
    return this.scheduleMessages();
  }

  /**
   * Process a single birthday job for a user
   * Overrides parent to use template and emailService
   */
  async processBirthdayJobForUser(userId: string, queueRecordId?: string): Promise<void> {
    return this.processMessageJobForUser(userId, queueRecordId);
  }

  /**
   * Handle user update - if birthday or timezone changes, update pending messages
   * Birthday-specific implementation
   */
  async handleUserUpdate(userId: string, oldUser: User, newUser: User): Promise<void> {
    const birthdayChanged = oldUser.birthday !== newUser.birthday;
    const timezoneChanged = oldUser.timezone !== newUser.timezone;

    if (!birthdayChanged && !timezoneChanged) {
      return;
    }

    // Check if birthday is TODAY (CURRENT TIME, not scheduled time)
    // Also check if birthday hour hasn't passed yet
    const isNewBirthdayToday =
      this.template.isDueToday(newUser) &&
      !hasBirthdayHourPassedToday(newUser.birthday, newUser.timezone, env.BIRTHDAY_HOUR);
    const wasOldBirthdayToday =
      this.template.isDueToday(oldUser) &&
      !hasBirthdayHourPassedToday(oldUser.birthday, oldUser.timezone, env.BIRTHDAY_HOUR);

    // Collect new record info for BullMQ queue (after transaction completes)
    let newRecordForQueue: { id: string; userId: string; jobId: string } | undefined;

    // Wrap delete, cancel, and insert in a transaction for thread-safety
    // This prevents race conditions when multiple instances handle same user update
    await db.transaction(async (tx) => {
      // Step 1: Get old message queue records (to cancel BullMQ jobs)
      // Initialize with empty array to avoid TS errors
      let oldRecords: Array<{ id: string; bullmqJobId: string | null }> = [];

      if (wasOldBirthdayToday) {
        const oldTodayUtcStr = new Date().toISOString().split('T')[0]!;
        oldRecords = await tx
          .select({
            id: messageQueue.id,
            bullmqJobId: messageQueue.bullmqJobId,
          })
          .from(messageQueue)
          .where(
            and(
              eq(messageQueue.userId, userId),
              eq(messageQueue.messageType, MESSAGE_TYPES.BIRTHDAY),
              eq(messageQueue.scheduledDateUtc, oldTodayUtcStr),
              inArray(messageQueue.status, [MESSAGE_STATUS.PENDING, MESSAGE_STATUS.PROCESSING]),
            ),
          );
      }

      // Step 2: Cancel BullMQ jobs for old records
      // This prevents workers from processing jobs that are being deleted
      for (const record of oldRecords) {
        if (record.bullmqJobId) {
          try {
            const job = await birthdayQueue.getJob(record.bullmqJobId);
            if (job) {
              await job.remove(); // Cancel the job from BullMQ queue
              console.log(`🚫 Cancelled BullMQ job: ${record.bullmqJobId}`);
            }
          } catch (error) {
            // Job might not exist in BullMQ (already processed/removed)
            console.log(`⚠️  Failed to cancel BullMQ job ${record.bullmqJobId}:`, error);
          }
        }
      }

      // Step 3: Delete old records from database
      if (oldRecords.length > 0) {
        const ids = oldRecords.map((r) => r.id);
        await tx.delete(messageQueue).where(inArray(messageQueue.id, ids));
        console.log(`🗑️  Deleted ${oldRecords.length} old message queue record(s)`);
      }

      // Step 4: If new birthday is today in new timezone, queue a new message
      if (isNewBirthdayToday) {
        const newTodayUtcStr = new Date().toISOString().split('T')[0]!;
        const jobId = `birthday-${userId}-${newTodayUtcStr}`;

        const [newRecord] = await tx
          .insert(messageQueue)
          .values({
            userId,
            messageType: MESSAGE_TYPES.BIRTHDAY,
            scheduledDateUtc: newTodayUtcStr,
            status: MESSAGE_STATUS.PENDING,
            bullmqJobId: jobId,
          })
          .onConflictDoNothing()
          .returning({ id: messageQueue.id });

        if (newRecord) {
          console.log(`📝 Created new message queue record: ${newRecord.id}`);
          newRecordForQueue = { id: newRecord.id, userId, jobId };
        } else {
          console.log(`⏭️ Message queue record already exists for ${newTodayUtcStr}`);
        }
      }
    });

    // Add to BullMQ for immediate processing (outside transaction)
    if (newRecordForQueue) {
      await birthdayQueue.add(
        this.getMessageJobName(),
        {
          userId: newRecordForQueue.userId,
          queueRecordId: newRecordForQueue.id,
          messageType: MESSAGE_TYPES.BIRTHDAY,
        },
        {
          jobId: newRecordForQueue.jobId,
          attempts: env.MAX_RETRY_ATTEMPTS,
          backoff: {
            type: 'exponential',
            delay: env.RETRY_DELAY_MS,
          },
          removeOnComplete: 100,
          removeOnFail: false,
        },
      );

      console.log(`🚀 Added BullMQ job: ${newRecordForQueue.jobId}`);
    }
  }
}

export const birthdayService = new BirthdayService();
