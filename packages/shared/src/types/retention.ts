export interface DataRetentionPolicy {
  id: string;
  project_id: string;
  event_retention_days: number;
  session_retention_days: number;
  context_retention_days: number;
  auto_scrub_pii: boolean;
  scrub_fields: string[];
  pii_patterns: string[];
  created_at: string;
  updated_at: string;
}

export interface DeletionRequest {
  id: string;
  project_id: string;
  request_type: 'agent_id' | 'session' | 'date_range';
  target_identifier: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  requested_at: string;
  completed_at?: string;
}

export interface CreateDeletionRequest {
  request_type: 'agent_id' | 'session' | 'date_range';
  target_identifier: string;
}

export interface UpdateRetentionRequest {
  event_retention_days?: number;
  session_retention_days?: number;
  context_retention_days?: number;
  auto_scrub_pii?: boolean;
  scrub_fields?: string[];
  pii_patterns?: string[];
}
