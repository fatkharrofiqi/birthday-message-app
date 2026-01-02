import { Queue } from 'bullmq';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/config/database';
import { env } from '@/config/env';
import { createRedisConnection } from '@/config/redis';
import { MESSAGE_STATUS, messageQueue } from '@/db/schema/messageQueue';
import { type User, users } from '@/db/schema/users';
import { emailService } from '@/services/emailService';

/**
 * Message template interface
 * Defines how to generate messages for different types
 */
export interface IMessageTemplate {
  /**
   * Generate message content for a user
   */
  generateMessage(user: User): string;

  /**
   * Generate unique job ID for BullMQ
   */
  generateJobId(userId: string, dateStr: string): string;

  /**
   * Check if message should be sent today for this user
   */
  isDueToday(user: User): boolean;
}

/**
 * Generic Message Service
 * Provides common functionality for all message types (Birthday, Anniversary, etc.)
 *
 * This service handles:
 * - Scheduling messages
 * - Processing messages
 * - Handling user updates
 * - Recovery of missed messages
 */
export class MessageService {
  protected queue: Queue;
  protected template: IMessageTemplate;
  protected messageType: string;

  constructor(template: IMessageTemplate, messageType: string, queueName: string) {
    this.template = template;
    this.messageType = messageType;
    this.queue = new Queue(queueName, {
      connection: createRedisConnection(),
    });
  }

  /**
   * Get users who should receive this message type today
   * To be overridden by specific message services if needed
   */
  protected async getUsersWithMessageToday(): Promise<Array<{ id: string }>> {
    // Base implementation - override in subclasses for custom logic
    throw new Error('getUsersWithMessageToday must be implemented by subclass');
  }

  /**
   * Reset stuck PROCESSING jobs to PENDING
   */
  async resetStuckProcessingJobs(): Promise<number> {
    const stuckThreshold = new Date(Date.now() - 30 * 60 * 1000); // 30 minutes ago
    const stuckThresholdStr = stuckThreshold.toISOString();

    console.log(`🔍 Checking for stuck PROCESSING jobs for ${this.messageType}...`);

    const stuckJobs = await db
      .update(messageQueue)
      .set({
        status: MESSAGE_STATUS.PENDING,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(messageQueue.messageType, this.messageType),
          eq(messageQueue.status, MESSAGE_STATUS.PROCESSING),
          sql`${messageQueue.updatedAt} < ${stuckThresholdStr}`,
        ),
      )
      .returning({ id: messageQueue.id, userId: messageQueue.userId });

    if (stuckJobs.length > 0) {
      console.log(`🔄 Reset ${stuckJobs.length} stuck job(s) from PROCESSING to PENDING`);
    } else {
      console.log('✅ No stuck jobs found');
    }

    return stuckJobs.length;
  }

  /**
   * Recover missed messages after service downtime
   */
  async recoverMissedMessages(): Promise<number> {
    console.log(`🔄 Running ${this.messageType} message recovery...`);

    // First, reset any stuck PROCESSING jobs
    await this.resetStuckProcessingJobs();

    // Get pending/failed messages from message_queue
    const pendingMessages = await db
      .select({
        id: messageQueue.id,
        userId: messageQueue.userId,
        bullmqJobId: messageQueue.bullmqJobId,
        status: messageQueue.status,
      })
      .from(messageQueue)
      .where(
        and(
          eq(messageQueue.messageType, this.messageType),
          inArray(messageQueue.status, [MESSAGE_STATUS.PENDING, MESSAGE_STATUS.FAILED]),
        ),
      );

    if (pendingMessages.length === 0) {
      console.log('✅ No messages to recover');
      return 0;
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // Queue to BullMQ for immediate processing
    await this.queue.addBulk(
      pendingMessages.map((msg) => ({
        name: this.getMessageJobName(),
        data: {
          userId: msg.userId,
          queueRecordId: msg.id,
          messageType: this.messageType,
        },
        opts: {
          jobId: msg.bullmqJobId || `recovery-${this.messageType}-${msg.userId}-${todayStr}`,
          attempts: env.MAX_RETRY_ATTEMPTS,
          backoff: {
            type: 'exponential',
            delay: env.RETRY_DELAY_MS,
          },
          removeOnComplete: 100,
          removeOnFail: false,
        },
      })),
    );

    console.log(`✅ Recovered ${pendingMessages.length} ${this.messageType} message(s)`);
    return pendingMessages.length;
  }

  /**
   * Schedule messages for users who should receive them today
   */
  async scheduleMessages(): Promise<void> {
    console.log(`⏰ Scheduler tick: Checking for ${this.messageType} messages...`);
    const todayUtcStr = new Date().toISOString().split('T')[0]!;

    // Step 1: Get users who should receive message today
    const targetUsers = await this.getUsersWithMessageToday();

    if (targetUsers.length === 0) {
      return;
    }

    // Step 2: Insert to message_queue (source of truth) with ON CONFLICT DO NOTHING
    const pendingRecords = await Promise.all(
      targetUsers.map(async (user) => {
        const jobId = this.template.generateJobId(user.id, todayUtcStr);

        // Use ON CONFLICT DO NOTHING for idempotency
        const result = await db
          .insert(messageQueue)
          .values({
            userId: user.id,
            messageType: this.messageType,
            scheduledDateUtc: todayUtcStr,
            status: MESSAGE_STATUS.PENDING,
            bullmqJobId: jobId,
          })
          .onConflictDoNothing()
          .returning({
            id: messageQueue.id,
            userId: messageQueue.userId,
            bullmqJobId: messageQueue.bullmqJobId,
          });

        return result[0]; // Will be undefined if conflict (already exists)
      }),
    );

    // Filter out undefined (already existed records)
    const newRecords = pendingRecords.filter((r) => r !== undefined);

    if (newRecords.length === 0) {
      return;
    }

    // Step 3: Queue only NEW records to BullMQ for immediate processing
    await this.queue.addBulk(
      newRecords.map((record) => ({
        name: this.getMessageJobName(),
        data: {
          userId: record.userId,
          queueRecordId: record.id,
          messageType: this.messageType,
        },
        opts: {
          jobId: record.bullmqJobId!,
          attempts: env.MAX_RETRY_ATTEMPTS,
          backoff: {
            type: 'exponential',
            delay: env.RETRY_DELAY_MS,
          },
          removeOnComplete: 100,
          removeOnFail: false,
        },
      })),
    );

    console.log(`📝 Queued ${newRecords.length} ${this.messageType} jobs to BullMQ`);
  }

  /**
   * Process a single message job for a user
   */
  async processMessageJobForUser(userId: string, queueRecordId?: string): Promise<void> {
    const todayUtcStr = new Date().toISOString().split('T')[0]!;

    // Get user first (outside transaction)
    const [user] = await db.select().from(users).where(eq(users.id, userId));

    if (!user) {
      throw new Error('User not found');
    }

    // Build the where condition for message_queue update
    const whereCondition = queueRecordId
      ? eq(messageQueue.id, queueRecordId)
      : and(
          eq(messageQueue.userId, userId),
          eq(messageQueue.messageType, this.messageType),
          eq(messageQueue.scheduledDateUtc, todayUtcStr),
        );

    try {
      // Mark as PROCESSING first (optimistic locking pattern)
      const [processingRecord] = await db
        .update(messageQueue)
        .set({
          status: MESSAGE_STATUS.PROCESSING,
          updatedAt: new Date(),
        })
        .where(
          and(
            whereCondition,
            inArray(messageQueue.status, [MESSAGE_STATUS.PENDING, MESSAGE_STATUS.FAILED]),
          ),
        )
        .returning({ id: messageQueue.id });

      // If no record was updated, either already processed or doesn't exist
      if (!processingRecord) {
        console.log(
          `⏭️  Skipping ${this.messageType} job for user ${userId} - already processed or not found`,
        );
        return;
      }

      // Generate and send message
      const message = this.template.generateMessage(user);
      await emailService.sendEmail({ email: user.email, message });

      // Update status SENT
      await db
        .update(messageQueue)
        .set({
          status: MESSAGE_STATUS.SENT,
          processedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(messageQueue.id, processingRecord.id));

      console.log(`✅ ${this.messageType} message sent to ${user.email}`);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      // Update status FAILED
      await db
        .update(messageQueue)
        .set({
          status: MESSAGE_STATUS.FAILED,
          lastError: errorMessage,
          retryCount: sql`${messageQueue.retryCount} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            whereCondition,
            inArray(messageQueue.status, [
              MESSAGE_STATUS.PROCESSING,
              MESSAGE_STATUS.PENDING,
              MESSAGE_STATUS.FAILED,
            ]),
          ),
        );

      // Re-throw error for BullMQ retry
      throw error;
    }
  }

  /**
   * Get the BullMQ job name for this message type
   */
  protected getMessageJobName(): string {
    return `send-${this.messageType}-message`;
  }
}
