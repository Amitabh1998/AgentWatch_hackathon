import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';
import { requireKeyType } from '../middleware/requireKeyType.js';
import { config } from '../config.js';

const router = Router();

// GET /replay/shared/:token — Unauthenticated replay via share token
router.get('/shared/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token;
    const payload = jwt.verify(token, config.jwtSecret) as unknown as { sessionId: string };
    const data = await getReplayData(payload.sessionId);
    if (!data) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Session not found' } });
      return;
    }
    res.json(data);
  } catch (err) {
    if (err instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Invalid or expired share token' } });
      return;
    }
    next(err);
  }
});

// All remaining replay endpoints require secret key
router.use(requireKeyType('secret'));

// GET /replay/:sessionId — Full session replay data
router.get('/:sessionId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sessionId = Array.isArray(req.params.sessionId) ? req.params.sessionId[0] : req.params.sessionId;
    const data = await getReplayData(sessionId, req.projectId);
    if (!data) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Session not found' } });
      return;
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// GET /replay/:sessionId/share — Generate share token
router.get('/:sessionId/share', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = jwt.sign(
      { sessionId: req.params.sessionId },
      config.jwtSecret,
      { expiresIn: '7d' }
    );
    res.json({ token, expires_in: '7d' });
  } catch (err) {
    next(err);
  }
});

async function getReplayData(sessionId: string, projectId?: string) {
  // Get session
  let sessionQuery = 'SELECT * FROM agent_sessions WHERE id = $1';
  const sessionParams: unknown[] = [sessionId];
  if (projectId) {
    sessionQuery += ' AND project_id = $2';
    sessionParams.push(projectId);
  }

  const { rows: sessions } = await pool.query(sessionQuery, sessionParams);
  if (sessions.length === 0) return null;

  const session = sessions[0];

  // Get all data in parallel
  const [eventsResult, reasoningResult, flagEvalsResult, parentResult] = await Promise.all([
    pool.query(
      'SELECT * FROM events WHERE session_id = $1 ORDER BY step_number ASC, timestamp ASC',
      [sessionId]
    ),
    pool.query(
      `SELECT ar.* FROM agent_reasoning ar
       JOIN events e ON ar.event_id = e.id
       WHERE e.session_id = $1
       ORDER BY ar.created_at ASC`,
      [sessionId]
    ),
    pool.query(
      'SELECT * FROM flag_evaluation_logs WHERE session_id = $1 ORDER BY evaluated_at ASC',
      [sessionId]
    ),
    session.parent_session_id
      ? pool.query('SELECT id, agent_id, agent_type, total_cost_cents FROM agent_sessions WHERE id = $1', [session.parent_session_id])
      : Promise.resolve({ rows: [] }),
  ]);

  // Get context snapshots referenced by events
  const snapshotHashes = eventsResult.rows
    .map((e) => e.context_snapshot_hash)
    .filter(Boolean);

  let snapshots: Record<string, unknown>[] = [];
  if (snapshotHashes.length > 0) {
    const uniqueHashes = [...new Set(snapshotHashes)];
    const { rows } = await pool.query(
      `SELECT hash, context FROM context_snapshots WHERE hash = ANY($1)`,
      [uniqueHashes]
    );
    snapshots = rows;
  }

  return {
    session,
    events: eventsResult.rows,
    reasoning: reasoningResult.rows,
    flag_evaluations: flagEvalsResult.rows,
    context_snapshots: snapshots,
    parent_session: parentResult.rows[0] ?? null,
  };
}

export default router;
