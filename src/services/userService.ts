import { Queue } from 'bullmq';
import { eq } from 'drizzle-orm';
import { db } from '@/config/database';
import { createRedisConnection } from '@/config/redis';
import { messageQueue } from '@/db/schema/messageQueue';
import { type User, users } from '@/db/schema/users';
import { birthdayService } from '@/services/birthdayService';
import type { CreateUserInput, UpdateUserInput } from '@/types';

const birthdayQueue = new Queue('birthday-queue', {
  connection: createRedisConnection(),
});

export class UserService {
  /**
   * Create a new user
   */
  async createUser(input: CreateUserInput): Promise<User> {
    const [user] = await db
      .insert(users)
      .values({
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        birthday: input.birthday,
        timezone: input.timezone,
      })
      .returning();

    if (!user) {
      throw new Error('Failed to create user');
    }

    return user;
  }

  /**
   * Get a user by ID
   */
  async getUserById(id: string): Promise<User | null> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user ?? null;
  }

  /**
   * Get a user by email
   */
  async getUserByEmail(email: string): Promise<User | null> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user ?? null;
  }

  /**
   * Update a user
   */
  async updateUser(id: string, input: UpdateUserInput): Promise<User | null> {
    // Get existing user first
    const existingUser = await this.getUserById(id);
    if (!existingUser) {
      return null;
    }

    const [updatedUser] = await db
      .update(users)
      .set({
        ...input,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();

    if (!updatedUser) {
      return null;
    }

    // Handle birthday/timezone changes for message scheduling
    await birthdayService.handleUserUpdate(id, existingUser, updatedUser);

    return updatedUser;
  }

  /**
   * Delete a user and cancel all pending BullMQ jobs
   * Cascade will delete related messages from message_queue
   */
  async deleteUser(id: string): Promise<boolean> {
    // Step 1: Get all message_queue records for this user
    const records = await db
      .select({ bullmqJobId: messageQueue.bullmqJobId })
      .from(messageQueue)
      .where(eq(messageQueue.userId, id));

    // Step 2: Cancel all BullMQ jobs for this user
    const jobsCancelled: string[] = [];
    for (const record of records) {
      if (record.bullmqJobId) {
        try {
          const job = await birthdayQueue.getJob(record.bullmqJobId);
          if (job) {
            await job.remove();
            jobsCancelled.push(record.bullmqJobId);
          }
        } catch (error) {
          console.log(`⚠️ Failed to cancel BullMQ job ${record.bullmqJobId}:`, error);
        }
      }
    }

    if (jobsCancelled.length > 0) {
      console.log(`🚫 Cancelled ${jobsCancelled.length} BullMQ job(s) for user ${id}`);
    }

    // Step 3: Delete user (cascade will delete message_queue records)
    const result = await db.delete(users).where(eq(users.id, id)).returning();
    return result.length > 0;
  }

  /**
   * Get all users
   */
  async getAllUsers(): Promise<User[]> {
    return db.select().from(users);
  }
}

export const userService = new UserService();
