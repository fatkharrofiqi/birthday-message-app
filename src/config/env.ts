import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default('3000').transform(Number),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().default('redis://localhost:6379'), // Redis URL for BullMQ
  EMAIL_SERVICE_URL: z.string().url(),
  MAX_RETRY_ATTEMPTS: z.string().default('5').transform(Number),
  RETRY_DELAY_MS: z.string().default('1000').transform(Number),
  BATCH_SIZE: z.string().default('100').transform(Number),
  BIRTHDAY_HOUR: z.string().default('9').transform(Number), // Hour to send birthday messages (0-23)
  WORKER_CONCURRENCY: z.string().default('5').transform(Number), // Number of jobs to process in parallel per worker
  APP_MODE: z.enum(['scheduler', 'worker', 'api']).default('scheduler'),
  SCHEDULER_INTERVAL_MS: z.string().default('60000').transform(Number), // Scheduler interval in milliseconds (default: 60000 = 1 minute)
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
