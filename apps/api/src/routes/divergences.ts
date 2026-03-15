import { Router, Request, Response, NextFunction } from 'express';
import { pool } from '../db/pool.js';
import { requireKeyType } from '../middleware/requireKeyType.js';

const router = Router();
router.use(requireKeyType('secret'));

// GET /divergences — List divergences across all sessions
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    const divergenceType = req.query.type as string;
    const minScore = parseFloat(req.query.min_score as string) || 0;
    const maxScore = parseFloat(req.query.max_score as string) || 1;

    let query = `
      SELECT sf.*, s.agent_id, s.agent_type, s.model
      FROM safety_flags sf
      JOIN agent_sessions s ON sf.session_id = s.id
      WHERE sf.project_id = $1
        AND sf.detector = 'say_do_divergence'
    `;
    const params: unknown[] = [req.projectId];
    let paramIndex = 2;

    if (divergenceType) {
      query += ` AND sf.evidence->>'divergence_type' = $${paramIndex}`;
      params.push(divergenceType);
      paramIndex++;
    }

    query += ` ORDER BY sf.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const { rows } = await pool.query(query, params);
    res.json({ divergences: rows, limit, offset });
  } catch (err) {
    next(err);
  }
});

// GET /divergences/stats — Aggregate stats
router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [totalSessions, divergentSessions, byType, trend] = await Promise.all([
      pool.query(
        'SELECT COUNT(*) as total FROM agent_sessions WHERE project_id = $1',
        [req.projectId]
      ),
      pool.query(
        `SELECT COUNT(DISTINCT session_id) as total FROM safety_flags
         WHERE project_id = $1 AND detector = 'say_do_divergence'`,
        [req.projectId]
      ),
      pool.query(
        `SELECT evidence->>'divergence_type' as type, COUNT(*) as count,
                AVG((evidence->>'alignment_score')::float) as avg_score
         FROM safety_flags
         WHERE project_id = $1 AND detector = 'say_do_divergence'
         GROUP BY evidence->>'divergence_type'`,
        [req.projectId]
      ),
      pool.query(
        `SELECT DATE(created_at) as date, COUNT(*) as count
         FROM safety_flags
         WHERE project_id = $1 AND detector = 'say_do_divergence'
           AND created_at > NOW() - INTERVAL '30 days'
         GROUP BY DATE(created_at)
         ORDER BY date`,
        [req.projectId]
      ),
    ]);

    const total = parseInt(totalSessions.rows[0].total);
    const divergent = parseInt(divergentSessions.rows[0].total);

    res.json({
      total_sessions: total,
      divergent_sessions: divergent,
      divergence_rate: total > 0 ? (divergent / total * 100).toFixed(1) : 0,
      by_type: byType.rows.map(r => ({
        type: r.type,
        count: parseInt(r.count),
        avg_alignment_score: parseFloat(r.avg_score) || 0,
      })),
      trend: trend.rows.map(r => ({
        date: r.date,
        count: parseInt(r.count),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /divergences/sessions/:sessionId — Divergences for a specific session
router.get('/sessions/:sessionId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(
      `SELECT sf.*, e.event_type, e.name as event_name, e.tool_name, e.step_number
       FROM safety_flags sf
       LEFT JOIN events e ON sf.event_id = e.id AND e.timestamp > NOW() - INTERVAL '90 days'
       WHERE sf.session_id = $1 AND sf.project_id = $2
         AND sf.detector = 'say_do_divergence'
       ORDER BY sf.created_at ASC`,
      [req.params.sessionId, req.projectId]
    );

    // Compute session alignment score
    const scores = rows
      .map(r => parseFloat(r.evidence?.alignment_score || '0.5'))
      .filter(s => !isNaN(s));
    const avgScore = scores.length > 0
      ? scores.reduce((a, b) => a + b, 0) / scores.length
      : 1.0;

    res.json({
      session_id: req.params.sessionId,
      divergences: rows,
      total: rows.length,
      avg_alignment_score: avgScore,
      session_alignment_pct: Math.round(avgScore * 100),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
