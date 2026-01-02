import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './users';

export const MESSAGE_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  SENT: 'sent',
  FAILED: 'failed',
} as const;

export type MessageStatus = (typeof MESSAGE_STATUS)[keyof typeof MESSAGE_STATUS];

export const MESSAGE_TYPES = {
  BIRTHDAY: 'birthday',
  ANNIVERSARY: 'anniversary', // Future extensibility
} as const;

export type MessageType = (typeof MESSAGE_TYPES)[keyof typeof MESSAGE_TYPES];

export const messageQueue = pgTable(
  'message_queue',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    messageType: varchar('message_type', { length: 50 }).notNull(),
    scheduledDateUtc: varchar('scheduled_date_utc', { length: 10 }).notNull(), // YYYY-MM-DD format in UTC for uniqueness
    status: varchar('status', { length: 20 }).default(MESSAGE_STATUS.PENDING).notNull(),
    retryCount: integer('retry_count').default(0).notNull(),
    lastError: text('last_error'),
    bullmqJobId: varchar('bullmq_job_id', { length: 100 }), // Track BullMQ job correlation
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // Prevent duplicate messages for same user/type/date
    unique('unique_user_message_per_day').on(
      table.userId,
      table.messageType,
      table.scheduledDateUtc,
    ),
    // Index for efficient querying of pending messages
    index('idx_message_queue_status').on(table.status),
    // Index for BullMQ job lookup
    index('idx_message_queue_bullmq_job_id').on(table.bullmqJobId),
  ],
);

export type MessageQueueItem = typeof messageQueue.$inferSelect;
export type NewMessageQueueItem = typeof messageQueue.$inferInsert;
