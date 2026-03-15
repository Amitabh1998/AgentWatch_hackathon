-- Say-Do Divergence Detections
CREATE TABLE IF NOT EXISTS say_do_detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  session_id UUID NOT NULL,
  event_id UUID,
  reasoning_excerpt TEXT NOT NULL,
  action_summary TEXT NOT NULL,
  alignment_score FLOAT NOT NULL,
  divergence_type VARCHAR(50),
  explanation TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_say_do_session ON say_do_detections(session_id);
CREATE INDEX IF NOT EXISTS idx_say_do_score ON say_do_detections(alignment_score);
CREATE INDEX IF NOT EXISTS idx_say_do_type ON say_do_detections(divergence_type);
CREATE INDEX IF NOT EXISTS idx_say_do_project ON say_do_detections(project_id, detected_at DESC);
