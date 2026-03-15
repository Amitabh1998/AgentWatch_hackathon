export interface AgentSession {
  id: string;
  project_id: string;
  agent_id: string;
  agent_type?: string;
  framework?: string;
  model?: string;
  status: 'active' | 'completed' | 'error';
  input_summary?: string;
  output_summary?: string;
  total_tokens: number;
  total_cost_cents: number;
  total_latency_ms: number;
  total_steps: number;
  metadata?: Record<string, unknown>;
  parent_session_id?: string;
  frozen_flags?: Record<string, unknown>;
  started_at: string;
  ended_at?: string;
  created_at: string;
}

export interface CreateSessionRequest {
  agent_id: string;
  agent_type?: string;
  framework?: string;
  model?: string;
  input_summary?: string;
  metadata?: Record<string, unknown>;
  parent_session_id?: string;
  freeze_flags?: boolean;
}

export interface UpdateSessionRequest {
  status?: 'active' | 'completed' | 'error';
  output_summary?: string;
  total_tokens?: number;
  total_cost_cents?: number;
  total_latency_ms?: number;
  total_steps?: number;
  metadata?: Record<string, unknown>;
  frozen_flags?: Record<string, unknown>;
  ended_at?: string;
}
