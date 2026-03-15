import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';

const router = Router();

const createSessionSchema = z.object({
  agent_id: z.string().min(1),
  agent_type: z.string().optional(),
  framework: z.string().optional(),
  model: z.string().optional(),
  input_summary: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
  parent_session_id: z.string().uuid().optional(),
  freeze_flags: z.boolean().optional(),
});

const updateSessionSchema = z.object({
  status: z.enum(['active', 'completed', 'error']).optional(),
  output_summary: z.string().optional(),
  total_tokens: z.number().int().optional(),
  total_cost_cents: z.number().int().optional(),
  total_latency_ms: z.number().int().optional(),
  total_steps: z.number().int().optional(),
  metadata: z.record(z.unknown()).optional(),
  frozen_flags: z.record(z.unknown()).optional(),
  ended_at: z.string().optional(),
});

// POST /sessions — Create a new agent session
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = createSessionSchema.parse(req.body);

    const { rows } = await pool.query(
      `INSERT INTO agent_sessions (
        project_id, agent_id, agent_type, framework, model,
        input_summary, metadata, parent_session_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        req.projectId,
        body.agent_id,
        body.agent_type,
        body.framework,
        body.model,
        body.input_summary,
        JSON.stringify(body.metadata ?? {}),
        body.parent_session_id,
      ]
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

// PATCH /sessions/:id — Update session
router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = updateSessionSchema.parse(req.body);

    // Build dynamic update query
    const updates: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    const ALLOWED_COLUMNS = ['status', 'output_summary', 'total_tokens', 'total_cost_cents', 'total_latency_ms', 'total_steps', 'metadata', 'frozen_flags', 'ended_at'];

    for (const [key, value] of Object.entries(body)) {
      if (value !== undefined && ALLOWED_COLUMNS.includes(key)) {
        const dbValue = typeof value === 'object' ? JSON.stringify(value) : value;
        updates.push(`${key} = $${paramIndex}`);
        values.push(dbValue);
        paramIndex++;
      }
    }

    if (updates.length === 0) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'No fields to update' } });
      return;
    }

    values.push(req.params.id);
    values.push(req.projectId);

    const { rows } = await pool.query(
      `UPDATE agent_sessions SET ${updates.join(', ')}
       WHERE id = $${paramIndex} AND project_id = $${paramIndex + 1}
       RETURNING *`,
      values
    );

    if (rows.length === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Session not found' } });
      return;
    }

    res.json(rows[0]);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.errors } });
      return;
    }
    next(err);
  }
});

// GET /sessions — List sessions (secret key)
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    const status = req.query.status as string;
    const agentType = req.query.agent_type as string;

    let query = `SELECT * FROM agent_sessions WHERE project_id = $1`;
    const params: unknown[] = [req.projectId];
    let paramIndex = 2;

    if (status) {
      query += ` AND status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }
    if (agentType) {
      query += ` AND agent_type = $${paramIndex}`;
      params.push(agentType);
      paramIndex++;
    }

    query += ` ORDER BY started_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const { rows } = await pool.query(query, params);
    res.json({ sessions: rows, limit, offset });
  } catch (err) {
    next(err);
  }
});

export default router;
