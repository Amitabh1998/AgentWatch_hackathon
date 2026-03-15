import { redis } from '../db/redis.js';

const STREAMS = {
  aggregation: 'agentwatch:jobs:aggregation',
  statistics: 'agentwatch:jobs:statistics',
  maintenance: 'agentwatch:jobs:maintenance',
} as const;

export async function pushAggregationJob(type: string, payload: Record<string, string>): Promise<void> {
  await redis.xadd(
    STREAMS.aggregation,
    '*',
    'type', type,
    'payload', JSON.stringify(payload),
    'created_at', new Date().toISOString()
  );
}

export async function pushStatisticsJob(type: string, payload: Record<string, string>): Promise<void> {
  await redis.xadd(
    STREAMS.statistics,
    '*',
    'type', type,
    'payload', JSON.stringify(payload),
    'created_at', new Date().toISOString()
  );
}

export async function pushMaintenanceJob(type: string, payload: Record<string, string>): Promise<void> {
  await redis.xadd(
    STREAMS.maintenance,
    '*',
    'type', type,
    'payload', JSON.stringify(payload),
    'created_at', new Date().toISOString()
  );
}
