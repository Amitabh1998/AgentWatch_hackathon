import { v4 as uuidv4 } from 'uuid';
import { pool } from '../db/pool.js';
import { pushAggregationJob } from './jobQueue.js';
import type { BatchEventPayload } from '@agentwatch/shared';

export async function ingestEventBatch(
  projectId: string,
  sessionId: string,
  events: BatchEventPayload[]
): Promise<{ accepted: number; rejected: number; errors: string[] }> {
  const errors: string[] = [];
  let accepted = 0;
  let rejected = 0;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      try {
        // Handle context snapshot deduplication
        if (event.context_snapshot_hash && event.context_snapshot) {
          await client.query(
            `INSERT INTO context_snapshots (hash, project_id, context, size_bytes)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (hash) DO NOTHING`,
            [
              event.context_snapshot_hash,
              projectId,
              JSON.stringify(event.context_snapshot),
              JSON.stringify(event.context_snapshot).length,
            ]
          );
        }

        const id = uuidv4();
        await client.query(
          `INSERT INTO events (
            id, project_id, session_id, event_type, name, model,
            prompt_tokens, completion_tokens, cost_cents, latency_ms,
            input, output, context_snapshot_hash, context_diff,
            tool_name, tool_input, tool_output, tool_status,
            metadata, step_number, parent_event_id, is_cached,
            active_flags, experiment_variant, timestamp
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10,
            $11, $12, $13, $14,
            $15, $16, $17, $18,
            $19, $20, $21, $22,
            $23, $24, $25
          )`,
          [
            id, projectId, sessionId, event.event_type, event.name, event.model,
            event.prompt_tokens, event.completion_tokens, event.cost_cents, event.latency_ms,
            event.input ? JSON.stringify(event.input) : null,
            event.output ? JSON.stringify(event.output) : null,
            event.context_snapshot_hash,
            event.context_diff ? JSON.stringify(event.context_diff) : null,
            event.tool_name,
            event.tool_input ? JSON.stringify(event.tool_input) : null,
            event.tool_output ? JSON.stringify(event.tool_output) : null,
            event.tool_status,
            JSON.stringify(event.metadata ?? {}),
            event.step_number,
            event.parent_event_id,
            event.is_cached ?? false,
            JSON.stringify(event.active_flags ?? {}),
            event.experiment_variant,
            event.timestamp ?? new Date().toISOString(),
          ]
        );

        accepted++;
      } catch (err) {
        rejected++;
        errors.push(`Event ${i}: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    }

    await client.query('COMMIT');

    // Push aggregation job
    await pushAggregationJob('aggregate_session', { session_id: sessionId }).catch(() => {});

    return { accepted, rejected, errors };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
