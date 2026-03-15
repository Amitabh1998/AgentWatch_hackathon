import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ingestEventBatch } from '../services/eventIngestion.js';

const router = Router();

const batchEventSchema = z.object({
  session_id: z.string().uuid(),
  events: z.array(z.object({
    event_type: z.string().min(1),
    name: z.string().optional(),
    model: z.string().optional(),
    prompt_tokens: z.number().int().optional(),
    completion_tokens: z.number().int().optional(),
    cost_cents: z.number().optional(),
    latency_ms: z.number().int().optional(),
    input: z.record(z.unknown()).optional(),
    output: z.record(z.unknown()).optional(),
    context_snapshot_hash: z.string().optional(),
    context_snapshot: z.record(z.unknown()).optional(),
    context_diff: z.array(z.record(z.unknown())).optional(),
    tool_name: z.string().optional(),
    tool_input: z.record(z.unknown()).optional(),
    tool_output: z.record(z.unknown()).optional(),
    tool_status: z.string().optional(),
    metadata: z.record(z.unknown()).optional(),
    step_number: z.number().int().optional(),
    parent_event_id: z.string().uuid().optional(),
    is_cached: z.boolean().optional(),
    active_flags: z.record(z.unknown()).optional(),
    experiment_variant: z.string().optional(),
    timestamp: z.string().optional(),
  })).min(1).max(500),
});

// POST /events/batch — Batch ingest events
router.post('/batch', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = batchEventSchema.parse(req.body);

    const result = await ingestEventBatch(
      req.projectId!,
      body.session_id,
      body.events
    );

    res.status(result.rejected > 0 ? 207 : 200).json(result);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.errors } });
      return;
    }
    next(err);
  }
});

export default router;
