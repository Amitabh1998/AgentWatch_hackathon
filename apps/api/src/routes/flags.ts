import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { pool } from '../db/pool.js';
import { redis } from '../db/redis.js';
import { requireKeyType } from '../middleware/requireKeyType.js';

const router = Router();

const createFlagSchema = z.object({
  key: z.string().min(1).max(255).regex(/^[a-z0-9_-]+$/),
  name: z.string().optional(),
  description: z.string().optional(),
  enabled: z.boolean().default(false),
  filters: z.record(z.unknown()).default({}),
  rollout_percentage: z.number().int().min(0).max(100).default(100),
  payload: z.record(z.unknown()).default({}),
});

const updateFlagSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  enabled: z.boolean().optional(),
  filters: z.record(z.unknown()).optional(),
  rollout_percentage: z.number().int().min(0).max(100).optional(),
  payload: z.record(z.unknown()).optional(),
});

// GET /flags/evaluate — Evaluate flags (publishable key OK)
router.get('/evaluate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const context = req.query.context ? JSON.parse(req.query.context as string) : {};
    const cacheKey = `flags:${req.projectId}`;

    // Try cache first
    let flags: Array<Record<string, unknown>>;
    const cached = await redis.get(cacheKey);
    if (cached) {
      flags = JSON.parse(cached);
    } else {
      const { rows } = await pool.query(
        'SELECT * FROM feature_flags WHERE project_id = $1',
        [req.projectId]
      );
      flags = rows;
      await redis.setex(cacheKey, 30, JSON.stringify(flags));
    }

    const results: Record<string, { enabled: boolean; payload: Record<string, unknown>; reason: string }> = {};

    for (const flag of flags) {
      const evaluation = evaluateFlag(flag, context, req.projectId!);
      results[flag.key as string] = evaluation;
    }

    res.json({ flags: results });
  } catch (err) {
    next(err);
  }
});

// Secret key required for CRUD operations
router.use(requireKeyType('secret'));

// GET /flags — List all flags
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      `SELECT f.*,
        (SELECT COUNT(*) FROM flag_evaluation_logs fel
         WHERE fel.flag_key = f.key AND fel.evaluated_at > NOW() - INTERVAL '24 hours'
         AND fel.session_id IN (SELECT id FROM agent_sessions WHERE project_id = f.project_id)
        ) as evaluation_count_24h
       FROM feature_flags f
       WHERE f.project_id = $1
       ORDER BY f.created_at DESC`,
      [req.projectId]
    );
    res.json({ flags: rows });
  } catch (err) {
    next(err);
  }
});

// POST /flags — Create flag
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = createFlagSchema.parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO feature_flags (project_id, key, name, description, enabled, filters, rollout_percentage, payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [req.projectId, body.key, body.name, body.description, body.enabled,
       JSON.stringify(body.filters), body.rollout_percentage, JSON.stringify(body.payload)]
    );
    // Invalidate cache
    await redis.del(`flags:${req.projectId}`);
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.errors } });
      return;
    }
    next(err);
  }
});

// PATCH /flags/:id — Update flag
router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = updateFlagSchema.parse(req.body);
    const updates: string[] = ['updated_at = NOW()'];
    const values: unknown[] = [];
    let paramIndex = 1;

    const ALLOWED_COLUMNS = ['name', 'description', 'enabled', 'filters', 'rollout_percentage', 'payload'];

    for (const [key, value] of Object.entries(body)) {
      if (value !== undefined && ALLOWED_COLUMNS.includes(key)) {
        updates.push(`${key} = $${paramIndex}`);
        values.push(typeof value === 'object' ? JSON.stringify(value) : value);
        paramIndex++;
      }
    }

    values.push(req.params.id, req.projectId);

    const { rows } = await pool.query(
      `UPDATE feature_flags SET ${updates.join(', ')}
       WHERE id = $${paramIndex} AND project_id = $${paramIndex + 1}
       RETURNING *`,
      values
    );

    if (rows.length === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Flag not found' } });
      return;
    }

    await redis.del(`flags:${req.projectId}`);
    res.json(rows[0]);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.errors } });
      return;
    }
    next(err);
  }
});

// DELETE /flags/:id — Delete flag
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM feature_flags WHERE id = $1 AND project_id = $2',
      [req.params.id, req.projectId]
    );

    if (rowCount === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Flag not found' } });
      return;
    }

    await redis.del(`flags:${req.projectId}`);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// GET /flags/:id/evaluations — Flag evaluation audit log
router.get('/:id/evaluations', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Get flag key first
    const { rows: flagRows } = await pool.query(
      'SELECT key FROM feature_flags WHERE id = $1 AND project_id = $2',
      [req.params.id, req.projectId]
    );
    if (flagRows.length === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Flag not found' } });
      return;
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const { rows } = await pool.query(
      `SELECT fel.* FROM flag_evaluation_logs fel
       JOIN agent_sessions s ON fel.session_id = s.id
       WHERE fel.flag_key = $1 AND s.project_id = $2
       ORDER BY fel.evaluated_at DESC
       LIMIT $3 OFFSET $4`,
      [flagRows[0].key, req.projectId, limit, offset]
    );

    res.json({ evaluations: rows, limit, offset });
  } catch (err) {
    next(err);
  }
});

function evaluateFlag(
  flag: Record<string, unknown>,
  context: Record<string, unknown>,
  projectId: string
): { enabled: boolean; payload: Record<string, unknown>; reason: string } {
  if (!flag.enabled) {
    return { enabled: false, payload: {}, reason: 'disabled' };
  }

  // Check targeting rules (filters)
  const filters = flag.filters as Record<string, unknown>;
  if (filters && Object.keys(filters).length > 0) {
    for (const [key, value] of Object.entries(filters)) {
      if (context[key] !== value) {
        return { enabled: false, payload: {}, reason: 'targeting_rule' };
      }
    }
  }

  // Check rollout percentage (deterministic hash)
  const rollout = flag.rollout_percentage as number;
  if (rollout < 100) {
    const hashInput = `${projectId}:${flag.key}:${JSON.stringify(context)}`;
    const hashHex = crypto.createHash('sha256').update(hashInput).digest('hex').substring(0, 8);
    const bucket = parseInt(hashHex, 16) % 100;
    if (bucket >= rollout) {
      return { enabled: false, payload: {}, reason: 'rollout_percentage' };
    }
  }

  return {
    enabled: true,
    payload: (flag.payload as Record<string, unknown>) ?? {},
    reason: 'match',
  };
}

export default router;
