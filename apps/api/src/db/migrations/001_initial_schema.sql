-- AgentWatch v2.0 Schema
-- All 11 tables + TimescaleDB hypertable + indexes

-- ============================================================
-- CORE TABLES
-- ============================================================

CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    publishable_key VARCHAR(128) UNIQUE NOT NULL,
    secret_key VARCHAR(128) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id),
    agent_id VARCHAR(255) NOT NULL,
    agent_type VARCHAR(255),
    framework VARCHAR(100),
    model VARCHAR(100),
    status VARCHAR(50) DEFAULT 'active',
    input_summary TEXT,
    output_summary TEXT,
    total_tokens INTEGER DEFAULT 0,
    total_cost_cents NUMERIC(10,4) DEFAULT 0,
    total_latency_ms INTEGER DEFAULT 0,
    total_steps INTEGER DEFAULT 0,
    metadata JSONB DEFAULT '{}',
    parent_session_id UUID REFERENCES agent_sessions(id),
    frozen_flags JSONB DEFAULT '{}',
    started_at TIMESTAMPTZ DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS context_snapshots (
    hash VARCHAR(64) PRIMARY KEY,
    project_id UUID REFERENCES projects(id),
    context JSONB NOT NULL,
    size_bytes INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id),
    session_id UUID REFERENCES agent_sessions(id),
    event_type VARCHAR(50) NOT NULL,
    name VARCHAR(255),
    model VARCHAR(100),
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    cost_cents NUMERIC(10,4),
    latency_ms INTEGER,
    input JSONB,
    output JSONB,
    context_snapshot_hash VARCHAR(64) REFERENCES context_snapshots(hash),
    context_diff JSONB,
    tool_name VARCHAR(255),
    tool_input JSONB,
    tool_output JSONB,
    tool_status VARCHAR(50),
    metadata JSONB DEFAULT '{}',
    step_number INTEGER,
    parent_event_id UUID,
    is_cached BOOLEAN DEFAULT false,
    active_flags JSONB DEFAULT '{}',
    experiment_variant VARCHAR(100),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, timestamp)
);

-- Convert events to TimescaleDB hypertable
SELECT create_hypertable('events', 'timestamp', if_not_exists => TRUE);

-- ============================================================
-- FEATURE FLAGS & EXPERIMENTS
-- ============================================================

CREATE TABLE IF NOT EXISTS feature_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id),
    key VARCHAR(255) NOT NULL,
    name VARCHAR(255),
    description TEXT,
    enabled BOOLEAN DEFAULT false,
    filters JSONB DEFAULT '{}',
    rollout_percentage INTEGER DEFAULT 100,
    payload JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS experiments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) DEFAULT 'draft',
    hypothesis TEXT,
    variants JSONB NOT NULL,
    primary_metric VARCHAR(100),
    filters JSONB DEFAULT '{}',
    results JSONB DEFAULT '{}',
    hash_algorithm VARCHAR(50) DEFAULT 'sha256',
    hash_salt VARCHAR(64),
    min_sample_size INTEGER DEFAULT 100,
    max_loss_threshold NUMERIC(5,4),
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS experiment_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    experiment_id UUID REFERENCES experiments(id),
    session_id UUID REFERENCES agent_sessions(id),
    variant_key VARCHAR(100) NOT NULL,
    resolved BOOLEAN,
    cost_cents NUMERIC(10,4),
    latency_ms INTEGER,
    accuracy_score NUMERIC(5,4),
    custom_metrics JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- AUDIT & REASONING
-- ============================================================

CREATE TABLE IF NOT EXISTS flag_evaluation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES agent_sessions(id),
    flag_key VARCHAR(255) NOT NULL,
    evaluation_context JSONB,
    result BOOLEAN NOT NULL,
    payload_returned JSONB,
    reason VARCHAR(255),
    evaluated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_reasoning (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL,
    reasoning_type VARCHAR(50),
    content TEXT,
    confidence NUMERIC(5,4),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- GDPR & DATA RETENTION
-- ============================================================

CREATE TABLE IF NOT EXISTS data_retention_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id) UNIQUE,
    event_retention_days INTEGER DEFAULT 90,
    session_retention_days INTEGER DEFAULT 365,
    context_retention_days INTEGER DEFAULT 30,
    auto_scrub_pii BOOLEAN DEFAULT false,
    scrub_fields TEXT[] DEFAULT ARRAY['input', 'output', 'tool_input', 'tool_output'],
    pii_patterns JSONB DEFAULT '["email", "phone", "ssn", "credit_card"]',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id),
    request_type VARCHAR(50) NOT NULL,
    target_identifier TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    requested_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- ============================================================
-- MIGRATION TRACKING
-- ============================================================

CREATE TABLE IF NOT EXISTS _migrations (
    name VARCHAR(255) PRIMARY KEY,
    applied_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_events_project_type ON events(project_id, event_type, timestamp);
CREATE INDEX IF NOT EXISTS idx_events_project_time ON events(project_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_project ON agent_sessions(project_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_flags_project_key ON feature_flags(project_id, key);
CREATE INDEX IF NOT EXISTS idx_assignments_experiment ON experiment_assignments(experiment_id);
CREATE INDEX IF NOT EXISTS idx_events_session_step ON events(session_id, step_number);
CREATE INDEX IF NOT EXISTS idx_events_project_cost ON events(project_id, cost_cents) WHERE cost_cents IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_events_project_time_type ON events(project_id, timestamp, event_type);
CREATE INDEX IF NOT EXISTS idx_events_errors ON events(session_id, timestamp) WHERE event_type = 'error';
CREATE INDEX IF NOT EXISTS idx_sessions_parent ON agent_sessions(parent_session_id) WHERE parent_session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sessions_status ON agent_sessions(project_id, status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_flag_eval_session ON flag_evaluation_logs(session_id, evaluated_at);
CREATE INDEX IF NOT EXISTS idx_context_project ON context_snapshots(project_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reasoning_event ON agent_reasoning(event_id);
