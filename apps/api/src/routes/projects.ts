import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { generatePublishableKey, generateSecretKey } from '../services/keyGenerator.js';
import { requireKeyType } from '../middleware/requireKeyType.js';

const router = Router();

const createProjectSchema = z.object({
  name: z.string().min(1).max(255),
});

// POST /projects — Create project (unauthenticated for initial setup)
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = createProjectSchema.parse(req.body);
    const publishableKey = generatePublishableKey();
    const secretKey = generateSecretKey();

    const { rows } = await pool.query(
      `INSERT INTO projects (name, publishable_key, secret_key)
       VALUES ($1, $2, $3)
       RETURNING id, name, publishable_key, secret_key, created_at`,
      [body.name, publishableKey, secretKey]
    );

    // Create default retention policy
    await pool.query(
      `INSERT INTO data_retention_policies (project_id) VALUES ($1)`,
      [rows[0].id]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.errors } });
      return;
    }
    next(err);
  }
});

// GET /projects/:id — Get project (secret key only)
router.get('/:id', requireKeyType('secret'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, publishable_key, secret_key, created_at FROM projects WHERE id = $1',
      [req.params.id]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Project not found' } });
      return;
    }

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// POST /projects/:id/keys/rotate — Rotate API keys (secret key only)
router.post('/:id/keys/rotate', requireKeyType('secret'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const newPublishableKey = generatePublishableKey();
    const newSecretKey = generateSecretKey();

    const { rows } = await pool.query(
      `UPDATE projects SET publishable_key = $1, secret_key = $2
       WHERE id = $3
       RETURNING id, name, publishable_key, secret_key, created_at`,
      [newPublishableKey, newSecretKey, req.params.id]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Project not found' } });
      return;
    }

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

export default router;
