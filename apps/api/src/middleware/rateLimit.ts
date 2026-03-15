import { Request, Response, NextFunction } from 'express';
import { redis } from '../db/redis.js';

const PUBLISHABLE_LIMIT = 1000; // per minute
const SECRET_LIMIT = 100; // per minute
const WINDOW_SECONDS = 60;

export async function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!req.projectId || !req.keyType) {
    next();
    return;
  }

  const limit = req.keyType === 'publishable' ? PUBLISHABLE_LIMIT : SECRET_LIMIT;
  const key = `ratelimit:${req.projectId}:${req.keyType}`;

  try {
    const current = await redis.incr(key);
    if (current === 1) {
      await redis.expire(key, WINDOW_SECONDS);
    }

    res.setHeader('X-RateLimit-Limit', limit);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, limit - current));

    if (current > limit) {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Too many requests' },
      });
      return;
    }

    next();
  } catch (err) {
    // If Redis is down, allow the request through
    next();
  }
}
