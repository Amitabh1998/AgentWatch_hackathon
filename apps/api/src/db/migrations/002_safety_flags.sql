-- Safety Flags table for runtime safety monitoring
CREATE TABLE IF NOT EXISTS safety_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id),
    session_id UUID REFERENCES agent_sessions(id),
    event_id UUID,
    detector VARCHAR(100) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    title VARCHAR(500) NOT NULL,
    description TEXT,
    evidence JSONB DEFAULT '{}',
    false_positive BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_safety_session ON safety_flags(session_id);
CREATE INDEX IF NOT EXISTS idx_safety_project ON safety_flags(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_safety_severity ON safety_flags(project_id, severity);

-- Add safety_score to sessions
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'agent_sessions' AND column_name = 'safety_score') THEN
        ALTER TABLE agent_sessions ADD COLUMN safety_score NUMERIC(5,2);
    END IF;
END $$;
