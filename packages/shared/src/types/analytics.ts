export interface OverviewMetrics {
  total_sessions: number;
  total_events: number;
  total_cost_cents: number;
  avg_latency_ms: number;
  error_rate: number;
  active_agents_24h: number;
}

export interface TrendDataPoint {
  bucket: string;
  value: number;
}

export interface CostBreakdownItem {
  label: string;
  cost_cents: number;
  event_count: number;
}
