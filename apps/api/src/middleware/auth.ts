import { Request, Response, NextFunction } from 'express';
import { pool } from '../db/pool.js';

declare global {
  namespace Express {
    interface Request {
      projectId?: string;
      keyType?: 'publishable' | 'secret';
    }
  }
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Missing or invalid Authorization header' } });
    return;
  }

  const key = authHeader.slice(7);

  try {
    // Check publishable key first (more common for SDK calls)
    if (key.startsWith('aw_pub_')) {
      const { rows } = await pool.query(
        'SELECT id FROM projects WHERE publishable_key = $1',
        [key]
      );
      if (rows.length === 0) {
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid API key' } });
        return;
      }
      req.projectId = rows[0].id;
      req.keyType = 'publishable';
      next();
      return;
    }

    // Check secret key
    if (key.startsWith('aw_sec_')) {
      const { rows } = await pool.query(
        'SELECT id FROM projects WHERE secret_key = $1',
        [key]
      );
      if (rows.length === 0) {
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid API key' } });
        return;
      }
      req.projectId = rows[0].id;
      req.keyType = 'secret';
      next();
      return;
    }

    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid API key format' } });
  } catch (err) {
    next(err);
  }
}
