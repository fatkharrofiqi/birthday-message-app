import Redis from 'ioredis';
import { env } from '@/config/env';

/**
 * Create a new Redis connection (for services that need dedicated connections)
 */
export function createRedisConnection(): Redis {
  return new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    retryStrategy: (times) => {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
  });
}
