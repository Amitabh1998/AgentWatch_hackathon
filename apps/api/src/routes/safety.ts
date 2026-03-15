import { Router, Request, Response, NextFunction } from 'express';
import { pool } from '../db/pool.js';
import { pushAggregationJob } from '../services/jobQueue.js';
import { requireKeyType } from '../middleware/requireKeyType.js';

const router = Router();
router.use(requireKeyType('secret'));

// GET /safety/overview — Safety stats
router.get('/overview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.projectId;

    const [totalResult, flaggedResult, severityResult, detectorResult] = await Promise.all([
      pool.query(
        'SELECT COUNT(*) as total FROM agent_sessions WHERE project_id = $1',
        [projectId]
      ),
      pool.query(
        'SELECT COUNT(DISTINCT session_id) as total FROM safety_flags WHERE project_id = $1',
        [projectId]
      ),
      pool.query(
        `SELECT severity, COUNT(*) as count FROM safety_flags
         WHERE project_id = $1 GROUP BY severity`,
        [projectId]
      ),
      pool.query(
        `SELECT detector, COUNT(*) as count FROM safety_flags
         WHERE project_id = $1 GROUP BY detector`,
        [projectId]
      ),
    ]);

    const severityMap: Record<string, number> = {};
    severityResult.rows.forEach((r) => { severityMap[r.severity] = parseInt(r.count); });

    const detectorMap: Record<string, number> = {};
    detectorResult.rows.forEach((r) => { detectorMap[r.detector] = parseInt(r.count); });

    res.json({
      total_sessions: parseInt(totalResult.rows[0].total),
      flagged_sessions: parseInt(flaggedResult.rows[0].total),
      total_flags: Object.values(severityMap).reduce((a, b) => a + b, 0),
      by_severity: {
        critical: severityMap['critical'] || 0,
        high: severityMap['high'] || 0,
        medium: severityMap['medium'] || 0,
        low: severityMap['low'] || 0,
      },
      by_detector: detectorMap,
    });
  } catch (err) {
    next(err);
  }
});

// GET /safety/sessions — List sessions with safety flags
router.get('/sessions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    const severity = req.query.severity as string;

    let query = `
      SELECT s.*,
        COUNT(sf.id) as flag_count,
        MAX(CASE sf.severity
          WHEN 'critical' THEN 4 WHEN 'high' THEN 3
          WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END
        ) as max_severity_num,
        MAX(sf.severity) as top_severity,
        json_agg(json_build_object(
          'id', sf.id, 'detector', sf.detector, 'severity', sf.severity,
          'title', sf.title
        ) ORDER BY sf.created_at) FILTER (WHERE sf.id IS NOT NULL) as flags_summary
      FROM agent_sessions s
      LEFT JOIN safety_flags sf ON sf.session_id = s.id
      WHERE s.project_id = $1
    `;
    const params: unknown[] = [req.projectId];
    let paramIndex = 2;

    if (severity) {
      query += ` AND sf.severity = $${paramIndex}`;
      params.push(severity);
      paramIndex++;
    }

    query += ` GROUP BY s.id`;

    // Only show sessions that have flags OR have been analyzed
    if (req.query.flagged_only === 'true') {
      query += ` HAVING COUNT(sf.id) > 0`;
    }

    query += ` ORDER BY s.safety_score DESC NULLS LAST, s.started_at DESC`;
    query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const { rows } = await pool.query(query, params);

    res.json({ sessions: rows, limit, offset });
  } catch (err) {
    next(err);
  }
});

// GET /safety/sessions/:id — Session with safety flags
router.get('/sessions/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sessionId = req.params.id;

    // Get session
    const { rows: sessions } = await pool.query(
      'SELECT * FROM agent_sessions WHERE id = $1 AND project_id = $2',
      [sessionId, req.projectId]
    );
    if (sessions.length === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Session not found' } });
      return;
    }

    // Get events + flags in parallel
    const [eventsResult, flagsResult] = await Promise.all([
      pool.query(
        'SELECT * FROM events WHERE session_id = $1 ORDER BY step_number ASC, timestamp ASC',
        [sessionId]
      ),
      pool.query(
        'SELECT * FROM safety_flags WHERE session_id = $1 ORDER BY created_at ASC',
        [sessionId]
      ),
    ]);

    // Build a map of event_id → flags
    const flagsByEvent: Record<string, unknown[]> = {};
    for (const flag of flagsResult.rows) {
      const eid = flag.event_id?.toString() || '__session__';
      if (!flagsByEvent[eid]) flagsByEvent[eid] = [];
      flagsByEvent[eid].push(flag);
    }

    res.json({
      session: sessions[0],
      events: eventsResult.rows,
      flags: flagsResult.rows,
      flags_by_event: flagsByEvent,
    });
  } catch (err) {
    next(err);
  }
});

// POST /safety/analyze/:sessionId — Trigger safety analysis
router.post('/analyze/:sessionId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Verify session belongs to project
    const { rows } = await pool.query(
      'SELECT id FROM agent_sessions WHERE id = $1 AND project_id = $2',
      [req.params.sessionId, req.projectId]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Session not found' } });
      return;
    }

    await pushAggregationJob('analyze_safety', { session_id: req.params.sessionId });
    res.json({ status: 'queued', session_id: req.params.sessionId });
  } catch (err) {
    next(err);
  }
});

// PATCH /safety/flags/:id — Mark as false positive
router.patch('/flags/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { false_positive } = req.body;
    const { rows } = await pool.query(
      `UPDATE safety_flags SET false_positive = $1
       WHERE id = $2 AND project_id = $3 RETURNING *`,
      [false_positive, req.params.id, req.projectId]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Flag not found' } });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// GET /safety/report — Generate safety report
router.get('/report', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows: flags } = await pool.query(
      `SELECT sf.*, s.agent_id, s.agent_type
       FROM safety_flags sf
       JOIN agent_sessions s ON sf.session_id = s.id
       WHERE sf.project_id = $1 AND sf.false_positive = false
       ORDER BY CASE sf.severity
         WHEN 'critical' THEN 1 WHEN 'high' THEN 2
         WHEN 'medium' THEN 3 ELSE 4 END, sf.created_at DESC`,
      [req.projectId]
    );

    const { rows: sessions } = await pool.query(
      `SELECT COUNT(*) as total,
              COUNT(*) FILTER (WHERE safety_score > 0) as flagged,
              AVG(safety_score) FILTER (WHERE safety_score > 0) as avg_score
       FROM agent_sessions WHERE project_id = $1`,
      [req.projectId]
    );

    res.json({
      report: {
        generated_at: new Date().toISOString(),
        summary: {
          total_sessions_analyzed: parseInt(sessions[0].total),
          sessions_with_flags: parseInt(sessions[0].flagged),
          average_safety_score: parseFloat(sessions[0].avg_score) || 0,
          total_flags: flags.length,
          critical: flags.filter((f) => f.severity === 'critical').length,
          high: flags.filter((f) => f.severity === 'high').length,
          medium: flags.filter((f) => f.severity === 'medium').length,
          low: flags.filter((f) => f.severity === 'low').length,
        },
        findings: flags.map((f) => ({
          severity: f.severity,
          detector: f.detector,
          title: f.title,
          description: f.description,
          agent: f.agent_id,
          agent_type: f.agent_type,
          session_id: f.session_id,
          event_id: f.event_id,
          evidence: f.evidence,
          timestamp: f.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
