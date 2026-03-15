export enum EventType {
  LLM_CALL = 'llm_call',
  TOOL_CALL = 'tool_call',
  DECISION = 'decision',
  RETRIEVAL = 'retrieval',
  ERROR = 'error',
  HUMAN_HANDOFF = 'human_handoff',
  OUTPUT = 'output',
  CUSTOM = 'custom',
}

export interface Event {
  id: string;
  project_id: string;
  session_id: string;
  event_type: EventType;
  name?: string;
  model?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  cost_cents?: number;
  latency_ms?: number;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  context_snapshot_hash?: string;
  context_diff?: Record<string, unknown>[];
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_output?: Record<string, unknown>;
  tool_status?: string;
  metadata?: Record<string, unknown>;
  step_number?: number;
  parent_event_id?: string;
  is_cached?: boolean;
  active_flags?: Record<string, unknown>;
  experiment_variant?: string;
  timestamp: string;
}

export interface BatchEventPayload {
  event_type: string;
  name?: string;
  model?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  cost_cents?: number;
  latency_ms?: number;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  context_snapshot_hash?: string;
  context_snapshot?: Record<string, unknown>;
  context_diff?: Record<string, unknown>[];
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_output?: Record<string, unknown>;
  tool_status?: string;
  metadata?: Record<string, unknown>;
  step_number?: number;
  parent_event_id?: string;
  is_cached?: boolean;
  active_flags?: Record<string, unknown>;
  experiment_variant?: string;
  timestamp?: string;
}

export interface BatchEventRequest {
  session_id: string;
  events: BatchEventPayload[];
}

export interface BatchEventResponse {
  accepted: number;
  rejected: number;
  errors: string[];
}
