import { Router, Request, Response, NextFunction } from 'express';
import { pool } from '../db/pool.js';
import { requireKeyType } from '../middleware/requireKeyType.js';

const router = Router();

// All analytics endpoints require secret key
router.use(requireKeyType('secret'));

// GET /analytics/overview
router.get('/overview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.projectId;

    const [sessionsResult, eventsResult, costResult, latencyResult, errorResult, agentsResult] =
      await Promise.all([
        pool.query(
          'SELECT COUNT(*) as total FROM agent_sessions WHERE project_id = $1',
          [projectId]
        ),
        pool.query(
          'SELECT COUNT(*) as total FROM events WHERE project_id = $1',
          [projectId]
        ),
        pool.query(
          'SELECT COALESCE(SUM(cost_cents), 0) as total FROM events WHERE project_id = $1',
          [projectId]
        ),
        pool.query(
          'SELECT COALESCE(AVG(latency_ms), 0) as avg FROM events WHERE project_id = $1 AND latency_ms IS NOT NULL',
          [projectId]
        ),
        pool.query(
          `SELECT
            CASE WHEN COUNT(*) = 0 THEN 0
            ELSE COUNT(*) FILTER (WHERE event_type = 'error')::float / COUNT(*)
            END as rate
           FROM events WHERE project_id = $1`,
          [projectId]
        ),
        pool.query(
          `SELECT COUNT(DISTINCT agent_id) as total FROM agent_sessions
           WHERE project_id = $1 AND started_at > NOW() - INTERVAL '24 hours'`,
          [projectId]
        ),
      ]);

    res.json({
      total_sessions: parseInt(sessionsResult.rows[0].total),
      total_events: parseInt(eventsResult.rows[0].total),
      total_cost_cents: parseFloat(costResult.rows[0].total),
      avg_latency_ms: parseFloat(latencyResult.rows[0].avg),
      error_rate: parseFloat(errorResult.rows[0].rate),
      active_agents_24h: parseInt(agentsResult.rows[0].total),
    });
  } catch (err) {
    next(err);
  }
});

// GET /analytics/events — Event explorer
router.get('/events', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    const eventType = req.query.event_type as string;
    const sessionId = req.query.session_id as string;
    const from = req.query.from as string;
    const to = req.query.to as string;

    let query = 'SELECT * FROM events WHERE project_id = $1';
    const params: unknown[] = [req.projectId];
    let paramIndex = 2;

    if (eventType) {
      query += ` AND event_type = $${paramIndex}`;
      params.push(eventType);
      paramIndex++;
    }
    if (sessionId) {
      query += ` AND session_id = $${paramIndex}`;
      params.push(sessionId);
      paramIndex++;
    }
    if (from) {
      query += ` AND timestamp >= $${paramIndex}`;
      params.push(from);
      paramIndex++;
    }
    if (to) {
      query += ` AND timestamp <= $${paramIndex}`;
      params.push(to);
      paramIndex++;
    }

    query += ` ORDER BY timestamp DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const { rows } = await pool.query(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM events WHERE project_id = $1';
    const countParams: unknown[] = [req.projectId];
    let countParamIndex = 2;

    if (eventType) {
      countQuery += ` AND event_type = $${countParamIndex}`;
      countParams.push(eventType);
      countParamIndex++;
    }
    if (sessionId) {
      countQuery += ` AND session_id = $${countParamIndex}`;
      countParams.push(sessionId);
      countParamIndex++;
    }

    const { rows: countRows } = await pool.query(countQuery, countParams);

    res.json({
      events: rows,
      total: parseInt(countRows[0].total),
      limit,
      offset,
    });
  } catch (err) {
    next(err);
  }
});

// GET /analytics/trends — Time-series trends
router.get('/trends', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const metric = (req.query.metric as string) || 'events';
    const interval = (req.query.interval as string) || 'hour';
    const from = (req.query.from as string) || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const to = (req.query.to as string) || new Date().toISOString();

    const bucketInterval = interval === 'day' ? '1 day' : interval === 'week' ? '1 week' : '1 hour';

    let valueExpr: string;
    switch (metric) {
      case 'cost':
        valueExpr = 'COALESCE(SUM(cost_cents), 0)';
        break;
      case 'latency':
        valueExpr = 'COALESCE(AVG(latency_ms), 0)';
        break;
      case 'errors':
        valueExpr = "COUNT(*) FILTER (WHERE event_type = 'error')";
        break;
      default:
        valueExpr = 'COUNT(*)';
    }

    const { rows } = await pool.query(
      `SELECT time_bucket($1::interval, timestamp) as bucket, ${valueExpr} as value
       FROM events
       WHERE project_id = $2 AND timestamp >= $3 AND timestamp <= $4
       GROUP BY bucket ORDER BY bucket`,
      [bucketInterval, req.projectId, from, to]
    );

    res.json(rows.map((r) => ({
      bucket: r.bucket,
      value: parseFloat(r.value),
    })));
  } catch (err) {
    next(err);
  }
});

export default router;
