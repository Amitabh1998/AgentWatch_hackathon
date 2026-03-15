export interface FeatureFlag {
  id: string;
  project_id: string;
  key: string;
  name?: string;
  description?: string;
  enabled: boolean;
  filters: Record<string, unknown>;
  rollout_percentage: number;
  payload: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  evaluation_count_24h?: number;
}

export interface CreateFlagRequest {
  key: string;
  name?: string;
  description?: string;
  enabled?: boolean;
  filters?: Record<string, unknown>;
  rollout_percentage?: number;
  payload?: Record<string, unknown>;
}

export interface UpdateFlagRequest {
  name?: string;
  description?: string;
  enabled?: boolean;
  filters?: Record<string, unknown>;
  rollout_percentage?: number;
  payload?: Record<string, unknown>;
}

export interface FlagEvaluateRequest {
  context: Record<string, unknown>;
}

export interface FlagEvaluationResult {
  enabled: boolean;
  payload: Record<string, unknown>;
  reason: string;
}

export interface FlagEvaluateResponse {
  flags: Record<string, FlagEvaluationResult>;
}

export interface FlagEvaluationLog {
  id: string;
  session_id: string;
  flag_key: string;
  evaluation_context?: Record<string, unknown>;
  result: boolean;
  payload_returned?: Record<string, unknown>;
  reason: string;
  evaluated_at: string;
}
