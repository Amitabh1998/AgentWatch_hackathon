import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { pushMaintenanceJob } from '../services/jobQueue.js';
import { requireKeyType } from '../middleware/requireKeyType.js';

const router = Router();

router.use(requireKeyType('secret'));

const updateRetentionSchema = z.object({
  event_retention_days: z.number().int().min(1).optional(),
  session_retention_days: z.number().int().min(1).optional(),
  context_retention_days: z.number().int().min(1).optional(),
  auto_scrub_pii: z.boolean().optional(),
  scrub_fields: z.array(z.string()).optional(),
  pii_patterns: z.array(z.string()).optional(),
});

const createDeletionSchema = z.object({
  request_type: z.enum(['agent_id', 'session', 'date_range']),
  target_identifier: z.string().min(1),
});

// GET /retention
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM data_retention_policies WHERE project_id = $1',
      [req.projectId]
    );
    res.json(rows[0] ?? null);
  } catch (err) {
    next(err);
  }
});

// PATCH /retention
router.patch('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = updateRetentionSchema.parse(req.body);
    const updates: string[] = ['updated_at = NOW()'];
    const values: unknown[] = [];
    let paramIndex = 1;

    const ALLOWED_COLUMNS = ['event_retention_days', 'session_retention_days', 'context_retention_days', 'auto_scrub_pii', 'scrub_fields', 'pii_patterns'];

    for (const [key, value] of Object.entries(body)) {
      if (value !== undefined && ALLOWED_COLUMNS.includes(key)) {
        updates.push(`${key} = $${paramIndex}`);
        values.push(Array.isArray(value) ? value : typeof value === 'object' ? JSON.stringify(value) : value);
        paramIndex++;
      }
    }

    values.push(req.projectId);

    const { rows } = await pool.query(
      `UPDATE data_retention_policies SET ${updates.join(', ')}
       WHERE project_id = $${paramIndex}
       RETURNING *`,
      values
    );

    res.json(rows[0]);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.errors } });
      return;
    }
    next(err);
  }
});

// POST /deletion-requests
router.post('/deletion-requests', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = createDeletionSchema.parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO deletion_requests (project_id, request_type, target_identifier)
       VALUES ($1, $2, $3) RETURNING *`,
      [req.projectId, body.request_type, body.target_identifier]
    );

    // Push maintenance job
    await pushMaintenanceJob('process_deletion', { deletion_request_id: rows[0].id });

    res.status(201).json(rows[0]);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.errors } });
      return;
    }
    next(err);
  }
});

// GET /deletion-requests
router.get('/deletion-requests', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM deletion_requests WHERE project_id = $1 ORDER BY requested_at DESC',
      [req.projectId]
    );
    res.json({ requests: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
