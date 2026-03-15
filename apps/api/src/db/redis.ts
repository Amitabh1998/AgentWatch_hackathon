import Redis from 'ioredis';
import { config } from '../config.js';

export const redis = new Redis.default(config.redisUrl, {
  maxRetriesPerRequest: 3,
  retryStrategy(times: number) {
    const delay = Math.min(times * 200, 2000);
    return delay;
  },
});

redis.on('error', (err: Error) => {
  console.error('Redis connection error:', err);
});
