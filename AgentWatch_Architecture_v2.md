# AgentWatch — PostHog for AI Agents
## Architecture & Technical Specification Document

**Version:** 2.0
**Date:** March 15, 2026
**Author:** Amitabh (with Claude)
**Changelog v2.0:** Incorporated 8 critical fixes from technical review — context diffing, flag freezing, deterministic hashing, cost rollups, horizontal scaling, dual API keys, GDPR compliance, additional indexes.

---

## 1. Product Overview

### 1.1 What Is AgentWatch?

AgentWatch is an open-source observability, testing, and optimization platform for AI agents. It does for AI agents what PostHog does for web applications — tracks every action, replays sessions, manages feature flags, and runs A/B tests.

### 1.2 Core Value Proposition

"See everything your AI agents do. Replay their decisions. Test before you ship. Optimize with data."

### 1.3 Target Users

- AI engineers building agents with LangChain, LangGraph, OpenAI SDK, CrewAI, or custom frameworks
- Engineering managers responsible for agent reliability in production
- Product managers measuring agent performance and ROI
- Compliance teams needing audit trails for agent decisions

### 1.4 Feature Set (MVP)

| Module | Description | PostHog Equivalent |
|--------|-------------|-------------------|
| **Agent Tracking** | Capture every LLM call, tool use, decision, and output | Event Analytics |
| **Agent Replay** | Step-by-step visual replay of agent sessions | Session Replay |
| **Agent Flags** | Toggle agent capabilities, models, prompts at runtime | Feature Flags |
| **Agent A/B Testing** | Compare prompt variants, model versions, tool configurations | Experimentation |
| **Dashboards** | Resolution rate, cost, latency, accuracy, error rate | Dashboards |

### 1.5 Launch Strategy (Updated)

**Launch after Phase 4 (Feature Flags)** — validate demand with tracking + replay + flags before investing in A/B testing. The "better together" story (observability + runtime config) is compelling enough for early adopters.

---

## 2. System Architecture

### 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     AGENT APPLICATION                        │
│  (User's Python/Node agent using any framework)              │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  AgentWatch SDK (Python / Node.js)                    │   │
│  │  - Decorators / middleware to capture events           │   │
│  │  - Feature flag evaluation (local cache + polling)     │   │
│  │  - Flag freezing at session start                     │   │
│  │  - A/B test variant assignment (deterministic hash)   │   │
│  │  - Context diffing (store deltas, not full snapshots) │   │
│  │  - Batched async event shipping                       │   │
│  └──────────────┬───────────────────────────────────────┘   │
└─────────────────┼───────────────────────────────────────────┘
                  │ HTTPS (batched events every 5s or 20 events)
                  │ Auth: Publishable key (ingestion only)
                  ▼
┌─────────────────────────────────────────────────────────────┐
│                   INGESTION LAYER                            │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Node.js / Express API Gateway                        │   │
│  │  POST /v1/events/batch    (publishable key)           │   │
│  │  POST /v1/sessions        (publishable key)           │   │
│  │  GET  /v1/flags/evaluate  (publishable key)           │   │
│  │  GET  /v1/ab/assign       (publishable key)           │   │
│  │  ─────────────────────────────────────────────────    │   │
│  │  CRUD /v1/flags/*         (secret key only)           │   │
│  │  CRUD /v1/experiments/*   (secret key only)           │   │
│  │  GET  /v1/replay/*        (secret key only)           │   │
│  │  GET  /v1/analytics/*     (secret key only)           │   │
│  └──────────────┬───────────────────────────────────────┘   │
└─────────────────┼───────────────────────────────────────────┘
                  │
          ┌───────┼────────┐
          ▼       ▼        ▼
┌──────────────┐ ┌──────┐ ┌──────────────────┐
│  PostgreSQL  │ │Redis │ │  Redis Streams    │
│  +Timescale  │ │Cache │ │  (Job Queue)      │
│              │ │      │ │                   │
│  - Events    │ │- Flag│ │  - Aggregation    │
│  - Sessions  │ │  eval│ │    jobs           │
│  - Flags     │ │  cach│ │  - Stats calc     │
│  - Exprmnts  │ │- Rate│ │    jobs           │
│  - Context   │ │  lmts│ │  - Anomaly detect │
│    snapshots │ │- Pub/│ │    jobs           │
│  - Retention │ │  sub │ │                   │
│    policies  │ │      │ │                   │
└──────────────┘ └──────┘ └────────┬──────────┘
                                    │
                          ┌─────────┴──────────┐
                          ▼                    ▼
┌─────────────────────────────┐  ┌─────────────────────────────┐
│  Python Engine (Worker 1)    │  │  Python Engine (Worker N)    │
│  FastAPI + Redis consumer    │  │  FastAPI + Redis consumer    │
│                              │  │                              │
│  - Session reconstruction    │  │  (Horizontally scalable)     │
│  - Metrics aggregation       │  │                              │
│  - A/B stats (pymc/arviz)    │  │  Each worker pulls from      │
│  - Funnel analysis           │  │  Redis Streams independently │
└──────────────────────────────┘  └──────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────┐
│                   FRONTEND                                    │
│                                                              │
│  Next.js Application                                         │
│  Auth: Secret key required for all dashboard access          │
│                                                              │
│  Pages:                                                      │
│  ├── /dashboard          (overview metrics & charts)         │
│  ├── /events             (event explorer & filtering)        │
│  ├── /replay/:sessionId  (visual agent session replay)       │
│  ├── /flags              (feature flag management)           │
│  ├── /experiments        (A/B test configuration & results)  │
│  ├── /funnels            (agent workflow funnel analysis)     │
│  ├── /settings           (project, API keys, team, retention)│
│  └── /onboarding         (SDK setup instructions)            │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Technology Stack

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| **Frontend** | Next.js 14 (App Router), Tailwind, shadcn/ui, Recharts | SSR for dashboards, modern React |
| **API Gateway** | Node.js + Express | High-throughput event ingestion, WebSocket support |
| **Processing Engine** | Python + FastAPI (multiple workers) | Statistical analysis, metric aggregation, horizontally scalable |
| **Job Queue** | Redis Streams | Decouple ingestion from processing, enable horizontal scaling |
| **Primary Database** | PostgreSQL (with TimescaleDB extension) | Time-series events + relational data |
| **Cache / Real-time** | Redis | Flag evaluation cache, pub/sub for live replay |
| **Statistical Libraries** | pymc, arviz, scipy | Bayesian A/B testing — battle-tested, not hand-rolled |
| **SDK** | Python (primary), Node.js (secondary) | Covers 90%+ of agent developers |

### 2.3 Database Schema

```sql
-- ============================================================
-- CORE TABLES
-- ============================================================

-- Projects (multi-tenant)
CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    
    -- FIX #7: Dual API key system
    publishable_key VARCHAR(64) UNIQUE NOT NULL,  -- client-safe, ingestion only
    secret_key VARCHAR(64) UNIQUE NOT NULL,        -- server-side, full access
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Agent Sessions (like PostHog sessions)
CREATE TABLE agent_sessions (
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
    total_cost_cents INTEGER DEFAULT 0,
    total_latency_ms INTEGER DEFAULT 0,
    total_steps INTEGER DEFAULT 0,
    metadata JSONB DEFAULT '{}',
    
    -- FIX #5: Parent-child session tracking for sub-agents
    parent_session_id UUID REFERENCES agent_sessions(id),
    
    -- FIX #3: Frozen flags at session start
    frozen_flags JSONB DEFAULT '{}',
    
    started_at TIMESTAMPTZ DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- FIX #2: Context Snapshot Deduplication
-- Store full context snapshots separately, reference by hash
-- ============================================================

CREATE TABLE context_snapshots (
    hash VARCHAR(64) PRIMARY KEY,          -- SHA-256 of context content
    project_id UUID REFERENCES projects(id),
    context JSONB NOT NULL,
    size_bytes INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Events (the core event stream)
CREATE TABLE events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id),
    session_id UUID REFERENCES agent_sessions(id),
    
    -- Event classification
    event_type VARCHAR(50) NOT NULL,
    -- Types: llm_call, tool_call, decision, error, human_handoff,
    --        retrieval, memory_read, memory_write, output, custom
    
    name VARCHAR(255),
    
    -- LLM-specific fields
    model VARCHAR(100),
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    cost_cents NUMERIC(10,4),
    latency_ms INTEGER,
    
    -- Input/Output capture
    input JSONB,
    output JSONB,
    
    -- FIX #2: Context diffing instead of full snapshots
    context_snapshot_hash VARCHAR(64) REFERENCES context_snapshots(hash),
    context_diff JSONB,                    -- delta from previous event's context
    
    -- Tool call specific
    tool_name VARCHAR(255),
    tool_input JSONB,
    tool_output JSONB,
    tool_status VARCHAR(50),
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    step_number INTEGER,
    parent_event_id UUID,
    
    -- FIX #5: Cache tracking for cost attribution
    is_cached BOOLEAN DEFAULT false,
    
    -- Flags & experiments active at time of event
    active_flags JSONB DEFAULT '{}',
    experiment_variant VARCHAR(100),
    
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- Convert events to TimescaleDB hypertable
SELECT create_hypertable('events', 'timestamp');

-- Feature Flags
CREATE TABLE feature_flags (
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

-- Experiments (A/B Tests)
CREATE TABLE experiments (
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
    
    -- FIX #4: Specify hashing algorithm for cross-SDK consistency
    hash_algorithm VARCHAR(50) DEFAULT 'sha256',
    hash_salt VARCHAR(64),                  -- unique per experiment for independence
    
    -- Guard rails
    min_sample_size INTEGER DEFAULT 100,
    max_loss_threshold NUMERIC(5,4),       -- auto-stop if variant is this much worse
    
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Experiment Assignments
CREATE TABLE experiment_assignments (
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
-- NEW TABLES FROM REVIEW
-- ============================================================

-- FIX #3: Flag evaluation audit log
CREATE TABLE flag_evaluation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES agent_sessions(id),
    flag_key VARCHAR(255) NOT NULL,
    evaluation_context JSONB,              -- what context was used
    result BOOLEAN NOT NULL,
    payload_returned JSONB,
    reason VARCHAR(255),                   -- 'targeting_rule', 'rollout_percentage', 'default', 'disabled'
    evaluated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Agent reasoning / chain-of-thought capture
CREATE TABLE agent_reasoning (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID REFERENCES events(id),
    reasoning_type VARCHAR(50),            -- 'planning', 'reflection', 'correction', 'tool_selection'
    content TEXT,
    confidence NUMERIC(5,4),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- FIX #8: GDPR & data retention
CREATE TABLE data_retention_policies (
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

-- Deletion requests (GDPR right to be forgotten)
CREATE TABLE deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id),
    request_type VARCHAR(50) NOT NULL,     -- 'agent_id', 'session', 'date_range'
    target_identifier TEXT NOT NULL,        -- the agent_id, session_id, or date range
    status VARCHAR(50) DEFAULT 'pending',  -- pending, processing, completed, failed
    requested_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- ============================================================
-- INDEXES (FIX #1: Comprehensive indexing)
-- ============================================================

-- Original indexes
CREATE INDEX idx_events_session ON events(session_id, timestamp);
CREATE INDEX idx_events_project_type ON events(project_id, event_type, timestamp);
CREATE INDEX idx_events_project_time ON events(project_id, timestamp DESC);
CREATE INDEX idx_sessions_project ON agent_sessions(project_id, started_at DESC);
CREATE INDEX idx_flags_project_key ON feature_flags(project_id, key);
CREATE INDEX idx_assignments_experiment ON experiment_assignments(experiment_id);

-- FIX #1: New indexes for hot query paths
CREATE INDEX idx_events_session_step ON events(session_id, step_number);
CREATE INDEX idx_events_project_cost ON events(project_id, cost_cents)
    WHERE cost_cents IS NOT NULL;
CREATE INDEX idx_events_project_time_type ON events(project_id, timestamp, event_type);
CREATE INDEX idx_events_errors ON events(session_id, timestamp)
    WHERE event_type = 'error';
CREATE INDEX idx_sessions_parent ON agent_sessions(parent_session_id)
    WHERE parent_session_id IS NOT NULL;
CREATE INDEX idx_sessions_status ON agent_sessions(project_id, status, started_at DESC);
CREATE INDEX idx_flag_eval_session ON flag_evaluation_logs(session_id, evaluated_at);
CREATE INDEX idx_context_project ON context_snapshots(project_id, created_at);
CREATE INDEX idx_reasoning_event ON agent_reasoning(event_id);
```

---

## 3. Module Specifications

### 3.1 Module 1: Agent Tracking (Event Analytics)

**Purpose:** Capture every meaningful action an agent takes.

**Event Types:**

| Event Type | Triggered When | Captured Data |
|-----------|---------------|---------------|
| `llm_call` | Agent calls an LLM | model, prompt, response, tokens, cost, latency |
| `tool_call` | Agent invokes a tool | tool name, input, output, status, latency |
| `decision` | Agent makes a routing decision | options considered, chosen option, reasoning |
| `retrieval` | Agent retrieves from vector DB/knowledge base | query, results, relevance scores |
| `error` | Something fails | error type, message, stack trace, context |
| `human_handoff` | Agent escalates to human | reason, context passed, handoff method |
| `output` | Agent produces final output | response text, confidence, citations |
| `custom` | Developer-defined event | any key-value pairs |

**SDK Usage Example (Python):**

```python
from agentwatch import AgentWatch

# FIX #7: Use publishable key for SDK (safe for client-side)
aw = AgentWatch(publishable_key="aw_pub_xxx")

# Automatic tracking with decorator
# FIX #3: Flags are frozen at session start by default
@aw.track_session(agent_type="support_agent", freeze_flags=True)
def handle_support_ticket(ticket):
    # All LLM calls, tool uses, etc. inside are auto-captured
    response = openai.chat.completions.create(...)
    
    # Manual custom event
    aw.capture("ticket_categorized", {
        "category": "billing",
        "confidence": 0.94
    })
    
    return response

# Or manual session management
with aw.session(agent_type="sdr_agent") as session:
    # Access frozen flags for this session
    model = session.get_flag("model_override", default="gpt-4o")
    
    session.capture("lead_scored", {"score": 85})
    result = my_agent.run(lead_data)
    session.set_outcome(resolved=True, cost_cents=12)
```

**SDK Usage Example (Node.js):**

```javascript
import { AgentWatch } from 'agentwatch';

const aw = new AgentWatch({ publishableKey: 'aw_pub_xxx' });

// Manual tracking with frozen flags
const session = aw.startSession({
    agentType: 'support_agent',
    freezeFlags: true  // Capture all flag values at session start
});

session.capture('llm_call', { model: 'gpt-4o', tokens: 1500 });
session.capture('tool_call', { tool: 'search_kb', status: 'success' });
session.end({ resolved: true });
```

**Auto-Instrumentation (Monkey-Patching):**

```python
aw = AgentWatch(publishable_key="aw_pub_xxx", auto_instrument=True)

# Automatically captures:
# - All openai.chat.completions.create() calls
# - All anthropic.messages.create() calls
# - All langchain chain.invoke() calls
# - All tool calls via langchain/langgraph
# No code changes needed in the agent itself
```

**Context Diffing (FIX #2):**

```python
# SDK internally handles context compression
# First event in session: full context stored as snapshot
# Subsequent events: only the diff from previous event is sent
# Reduces storage by ~80% for typical multi-step agents

# This is transparent to the developer — they don't need to do anything
# The SDK computes diffs automatically using jsonpatch (RFC 6902)
```

### 3.2 Module 2: Agent Replay

**Purpose:** Visual step-by-step replay of an agent's session, showing every decision, LLM call, tool use, and the context at each step.

**UI Components:**

```
┌─────────────────────────────────────────────────────────────────┐
│ Agent Replay: Session abc-123                                    │
│ Agent: support_agent | Model: gpt-4o | Duration: 12.3s          │
│ Status: ✅ Resolved | Cost: $0.034 | Tokens: 2,847              │
│ Frozen Flags: use_rag=true, model=gpt-4o                        │
│ Experiment: model_test → variant_a (Claude Sonnet)               │
├─────────────────────┬───────────────────────────────────────────┤
│                     │                                           │
│  TIMELINE           │  DETAIL PANEL                             │
│                     │                                           │
│  ▶ 0.0s INPUT       │  Step 3: Tool Call — search_knowledge_base│
│    "How do I..."    │                                           │
│                     │  Input:                                   │
│  ▶ 0.1s LLM_CALL   │  {"query": "refund policy premium plan"}  │
│    Reasoning...     │                                           │
│    💭 Planning:     │  Output:                                  │
│    "Need to check   │  [3 results returned]                     │
│     refund policy"  │  - "Premium users can request..."         │
│                     │  - "Refunds are processed within..."      │
│  ● 0.8s TOOL_CALL  │                                           │
│    search_kb ✅     │  Latency: 340ms | Cached: No              │
│                     │  Status: Success                          │
│  ▶ 1.2s LLM_CALL   │                                           │
│    Synthesizing...  │  Context (reconstructed from diffs):      │
│                     │  [Expandable JSON viewer]                 │
│  ▶ 2.1s DECISION   │                                           │
│    → Issue refund   │  Flag Evaluation Log:                     │
│                     │  use_rag → true (targeting_rule)          │
│  ▶ 2.3s TOOL_CALL  │                                           │
│    process_refund ✅│  Cost breakdown:                          │
│    💰 $0.002       │  This step: $0.002                        │
│                     │  Session total: $0.034                    │
│  ▶ 3.0s OUTPUT      │  Parent session: $0.089 (rolled up)       │
│    "I've processed" │                                           │
│                     │                                           │
├─────────────────────┴───────────────────────────────────────────┤
│ [◀ Prev] [▶ Next] [▶▶ Play] [Speed: 1x] [Compare] [Share]     │
└─────────────────────────────────────────────────────────────────┘
```

**Key Replay Features:**
- Click any step to see full input/output/context (reconstructed from diffs)
- See frozen flag values and flag evaluation reasons
- See which experiment variant was assigned and why
- View chain-of-thought / agent reasoning at each step
- Cost breakdown per step with parent session rollup
- Highlight errors, cached responses, and anomalies
- Filter by event type
- Share replay link with team members
- Compare two sessions side-by-side

**Context Reconstruction (FIX #2):**

```
// Replay page reconstructs full context by applying diffs sequentially:
// Step 1: Load context_snapshot (full) for first event
// Step 2: Apply context_diff from event 2 → get context at step 2
// Step 3: Apply context_diff from event 3 → get context at step 3
// ...and so on
// This is done client-side in the replay viewer for instant navigation
```

### 3.3 Module 3: Feature Flags

**Purpose:** Toggle agent capabilities, models, prompts, and behaviors at runtime without redeploying.

**FIX #3: Flag Freezing at Session Start**

```python
# When a session starts with freeze_flags=True:
# 1. SDK evaluates ALL flags for this agent context
# 2. Results are stored in agent_sessions.frozen_flags
# 3. All subsequent flag checks within this session use frozen values
# 4. Flag evaluation reasons are logged to flag_evaluation_logs table

# This prevents mid-session inconsistency if flags change during execution
```

**SDK Usage:**

```python
# Check a boolean flag (uses frozen value within a session)
if session.is_flag_enabled("use_claude_sonnet"):
    model = "claude-sonnet-4-20250514"
else:
    model = "gpt-4o"

# Get a flag payload
prompt_config = session.get_flag_payload("system_prompt_v2", default={
    "prompt": "You are a helpful assistant",
    "temperature": 0.7
})

# Outside a session (uses live values, polled every 30s from Redis cache)
if aw.is_flag_enabled("maintenance_mode", context={"agent_type": "support"}):
    return "System is under maintenance"
```

**Flag Management UI:**

```
┌─────────────────────────────────────────────────────────┐
│ Feature Flags                                    [+ New] │
├─────────────────────────────────────────────────────────┤
│                                                          │
│ 🟢 use_claude_sonnet                                     │
│    Rollout: 25% | Filters: agent_type = "support"        │
│    Payload: {"model": "claude-sonnet-4-20250514"}        │
│    Evaluations (24h): 1,247 | True: 312 (25.0%)         │
│    [Edit] [Disable] [View Eval Log] [Delete]             │
│                                                          │
│ 🟢 enable_rag_retrieval                                  │
│    Rollout: 100% | Filters: none                         │
│    Evaluations (24h): 4,891 | True: 4,891 (100%)        │
│    [Edit] [Disable] [View Eval Log] [Delete]             │
│                                                          │
│ 🔴 experimental_multi_agent                              │
│    Rollout: 0% | Filters: environment = "staging"        │
│    [Edit] [Enable] [Delete]                              │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

### 3.4 Module 4: A/B Testing (Experiments)

**FIX #4: Deterministic Hashing Specification**

All SDKs (Python and Node.js) must produce identical variant assignments for the same input. The algorithm:

```python
import hashlib

def assign_variant(project_id: str, experiment_key: str, 
                   session_id: str, hash_salt: str, 
                   variants: list) -> str:
    """
    Deterministic variant assignment using SHA-256.
    Identical implementation in Python and Node.js SDKs.
    """
    # Build hash input
    hash_input = f"{project_id}:{experiment_key}:{hash_salt}:{session_id}"
    
    # SHA-256 hash → take first 8 hex chars → convert to int → mod 10000
    hash_hex = hashlib.sha256(hash_input.encode('utf-8')).hexdigest()[:8]
    bucket = int(hash_hex, 16) % 10000  # 0-9999 for 0.01% granularity
    
    # Assign to variant based on cumulative weights
    cumulative = 0
    for variant in variants:
        cumulative += variant['weight'] * 100  # weight is 0-100, scale to 0-10000
        if bucket < cumulative:
            return variant['key']
    
    return variants[-1]['key']  # fallback to last variant
```

```javascript
// Node.js equivalent (must produce identical results)
const crypto = require('crypto');

function assignVariant(projectId, experimentKey, sessionId, hashSalt, variants) {
    const hashInput = `${projectId}:${experimentKey}:${hashSalt}:${sessionId}`;
    const hashHex = crypto.createHash('sha256')
        .update(hashInput, 'utf8')
        .digest('hex')
        .substring(0, 8);
    const bucket = parseInt(hashHex, 16) % 10000;
    
    let cumulative = 0;
    for (const variant of variants) {
        cumulative += variant.weight * 100;
        if (bucket < cumulative) return variant.key;
    }
    return variants[variants.length - 1].key;
}
```

**SDK Usage:**

```python
# Get experiment variant (deterministic — same session always gets same variant)
variant = session.get_experiment_variant("model_comparison")

if variant == "control":
    model = "gpt-4o"
elif variant == "variant_a":
    model = "claude-sonnet-4-20250514"

# ... run agent ...

# Report outcome
session.report_experiment_outcome("model_comparison", {
    "resolved": True,
    "cost_cents": 3.4,
    "latency_ms": 2100,
    "csat_score": 4.5
})
```

**Statistical Engine (Python — uses pymc/arviz, FIX #5 from review):**

```python
# DO NOT implement Bayesian statistics from scratch
# Use battle-tested libraries:

import pymc as pm
import arviz as az
from scipy import stats

def calculate_experiment_results(control_data, variant_data):
    """
    Bayesian A/B test using pymc.
    Returns posterior probability that variant > control.
    """
    with pm.Model() as model:
        # Priors
        p_control = pm.Beta('p_control', alpha=1, beta=1)
        p_variant = pm.Beta('p_variant', alpha=1, beta=1)
        
        # Likelihoods
        pm.Binomial('obs_control', n=len(control_data), 
                     p=p_control, observed=sum(control_data))
        pm.Binomial('obs_variant', n=len(variant_data), 
                     p=p_variant, observed=sum(variant_data))
        
        # Derived
        diff = pm.Deterministic('diff', p_variant - p_control)
        
        # Sample
        trace = pm.sample(2000, return_inferencedata=True)
    
    # Probability variant > control
    prob_variant_better = (trace.posterior['diff'] > 0).mean().values
    
    return {
        "prob_variant_better": float(prob_variant_better),
        "control_mean": float(trace.posterior['p_control'].mean()),
        "variant_mean": float(trace.posterior['p_variant'].mean()),
        "credible_interval": az.hdi(trace, var_names=['diff']).to_dict()
    }
```

**Experiment Results UI:**

```
┌─────────────────────────────────────────────────────────────┐
│ Experiment: Model Comparison                                 │
│ Status: Running | Started: March 10 | Sessions: 1,247        │
│ Hash: SHA-256 | Salt: exp_mc_8f3a                            │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│ Primary Metric: Resolution Rate                              │
│                                                              │
│  Control (GPT-4o)          ████████████████░░░░  72.3%       │
│  N=624                     95% CI: [68.1%, 76.5%]            │
│                                                              │
│  Variant A (Claude Sonnet) ██████████████████░░  78.1%       │
│  N=623                     95% CI: [74.0%, 82.2%]            │
│                                                              │
│  P(Variant A > Control): 96.8% | ✅ High confidence          │
│                                                              │
│ Secondary Metrics:                                           │
│  Avg Cost:    Control $0.041  |  Variant A $0.028  (-31.7%)  │
│  Avg Latency: Control 2.3s   |  Variant A 1.8s    (-21.7%)  │
│                                                              │
│ Guard Rails:                                                 │
│  Min sample: 100 ✅ | Max loss threshold: not triggered ✅   │
│                                                              │
│ [Stop Experiment] [Ship Variant A] [View Sessions]           │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. API Specification

### 4.1 Authentication (FIX #7)

Two key types:

| Key Type | Prefix | Permissions | Use Case |
|----------|--------|------------|----------|
| **Publishable** | `aw_pub_` | Ingest events, evaluate flags, get variants | SDK (safe for client-side) |
| **Secret** | `aw_sec_` | Everything: CRUD flags, experiments, replay, analytics | Dashboard, admin API |

### 4.2 Node.js / Express API Gateway

```
BASE URL: /api/v1

# ── PUBLISHABLE KEY ENDPOINTS (SDK-facing) ──────────────────
POST   /events/batch              # Batch ingest events
POST   /sessions                  # Create a new agent session
PATCH  /sessions/:id              # Update session (set outcome, end)
GET    /flags/evaluate            # Evaluate flags for an agent context
POST   /experiments/assign        # Get variant assignment for a session
POST   /experiments/outcome       # Report outcome for a session

# ── SECRET KEY ENDPOINTS (Dashboard-facing) ─────────────────
# Replay
GET    /replay/:sessionId         # Get full session timeline

# Feature Flags
GET    /flags                     # Get all flags
POST   /flags                     # Create flag
PATCH  /flags/:id                 # Update flag
DELETE /flags/:id                 # Delete flag
GET    /flags/:id/evaluations     # Get evaluation audit log

# Experiments
GET    /experiments               # List experiments
POST   /experiments               # Create experiment
PATCH  /experiments/:id           # Update experiment
GET    /experiments/:id/results   # Get results

# Analytics
GET    /analytics/overview        # High-level metrics
GET    /analytics/events          # Event explorer with filtering
GET    /analytics/funnels         # Funnel analysis
GET    /analytics/trends          # Time-series trends
GET    /analytics/costs           # Cost breakdown with parent rollups

# Project Management
POST   /projects                  # Create project
GET    /projects/:id              # Get project
POST   /projects/:id/keys/rotate # Rotate API keys

# GDPR / Data Retention (FIX #8)
GET    /retention                  # Get retention policy
PATCH  /retention                  # Update retention policy
POST   /deletion-requests         # Request data deletion
GET    /deletion-requests          # List deletion requests
```

### 4.3 Python Engine API (Internal — via Redis Streams)

```
Jobs consumed from Redis Streams (not HTTP — FIX #6):

STREAM: agentwatch:jobs:aggregation
  - aggregate_session    {session_id}
  - aggregate_project    {project_id, time_range}

STREAM: agentwatch:jobs:statistics
  - calculate_experiment {experiment_id}
  - calculate_funnel     {project_id, funnel_definition}

STREAM: agentwatch:jobs:maintenance
  - enforce_retention    {project_id}
  - scrub_pii           {project_id, session_ids}
  - process_deletion    {deletion_request_id}

# Health check endpoint (HTTP, for container orchestration)
GET /engine/health
```

---

## 5. Frontend Pages

### 5.1 Page Structure (Next.js App Router)

```
app/
├── (auth)/
│   ├── login/page.tsx
│   └── register/page.tsx
├── (dashboard)/
│   ├── layout.tsx                  # Sidebar + header layout
│   ├── page.tsx                    # Dashboard overview
│   ├── events/
│   │   └── page.tsx                # Event explorer
│   ├── replay/
│   │   ├── page.tsx                # Session list
│   │   └── [sessionId]/page.tsx    # Individual session replay
│   ├── flags/
│   │   ├── page.tsx                # Feature flag list
│   │   └── [id]/
│   │       └── evaluations/page.tsx # Flag eval audit log
│   ├── experiments/
│   │   ├── page.tsx                # Experiment list
│   │   ├── new/page.tsx            # Create experiment
│   │   └── [id]/page.tsx           # Experiment results
│   ├── funnels/
│   │   └── page.tsx                # Funnel analysis
│   ├── costs/
│   │   └── page.tsx                # Cost analysis with parent-child rollups
│   └── settings/
│       ├── page.tsx                # Project settings, API keys, team
│       ├── retention/page.tsx      # Data retention policies
│       └── deletion/page.tsx       # GDPR deletion requests
└── onboarding/
    └── page.tsx                    # SDK setup instructions
```

---

## 6. SDK Design

### 6.1 Python SDK

```
agentwatch-python/
├── agentwatch/
│   ├── __init__.py
│   ├── client.py               # Main AgentWatch client
│   ├── session.py              # Session management + flag freezing
│   ├── events.py               # Event capture and batching
│   ├── flags.py                # Feature flag evaluation + caching
│   ├── experiments.py          # A/B test variant assignment (SHA-256)
│   ├── context_diff.py         # Context diffing using jsonpatch (RFC 6902)
│   ├── pii_scrubber.py         # Client-side PII detection before sending
│   ├── auto_instrument/
│   │   ├── __init__.py
│   │   ├── openai_patch.py
│   │   ├── anthropic_patch.py
│   │   ├── langchain_patch.py
│   │   └── litellm_patch.py
│   └── transport.py            # Async HTTP transport with batching
├── tests/
│   ├── test_hashing.py         # Cross-SDK hashing consistency tests
│   ├── test_context_diff.py
│   └── test_flag_freezing.py
├── setup.py
└── README.md
```

### 6.2 Node.js SDK

```
agentwatch-node/
├── src/
│   ├── index.ts
│   ├── client.ts
│   ├── session.ts
│   ├── events.ts
│   ├── flags.ts
│   ├── experiments.ts          # Must produce identical hashes as Python SDK
│   ├── contextDiff.ts          # jsonpatch (RFC 6902) implementation
│   ├── piiScrubber.ts
│   ├── middleware.ts
│   └── transport.ts
├── tests/
│   ├── hashing.test.ts         # Cross-SDK hashing consistency tests
│   └── contextDiff.test.ts
├── package.json
└── README.md
```

**Cross-SDK Test Vectors (FIX #4):**

```json
// Both SDKs must produce identical results for these test cases:
{
    "test_vectors": [
        {
            "project_id": "proj_test_123",
            "experiment_key": "model_comparison",
            "hash_salt": "salt_abc",
            "session_id": "sess_001",
            "expected_bucket": 7234,
            "variants": [
                {"key": "control", "weight": 50},
                {"key": "variant_a", "weight": 50}
            ],
            "expected_variant": "variant_a"
        },
        {
            "project_id": "proj_test_123",
            "experiment_key": "model_comparison",
            "hash_salt": "salt_abc",
            "session_id": "sess_002",
            "expected_bucket": 3891,
            "expected_variant": "control"
        }
    ]
}
```

---

## 7. Project Structure

### 7.1 Monorepo Layout

```
agentwatch/
├── apps/
│   ├── web/                    # Next.js frontend
│   │   ├── app/
│   │   ├── components/
│   │   ├── lib/
│   │   ├── package.json
│   │   └── next.config.js
│   │
│   ├── api/                    # Node.js + Express API gateway
│   │   ├── src/
│   │   │   ├── routes/
│   │   │   │   ├── events.ts
│   │   │   │   ├── sessions.ts
│   │   │   │   ├── flags.ts
│   │   │   │   ├── experiments.ts
│   │   │   │   ├── replay.ts
│   │   │   │   ├── analytics.ts
│   │   │   │   └── retention.ts    # NEW: GDPR endpoints
│   │   │   ├── middleware/
│   │   │   │   ├── auth.ts         # Dual key validation
│   │   │   │   ├── rateLimit.ts
│   │   │   │   └── keyType.ts      # publishable vs secret key check
│   │   │   ├── services/
│   │   │   │   ├── eventIngestion.ts
│   │   │   │   ├── flagEvaluation.ts
│   │   │   │   ├── jobQueue.ts     # NEW: Redis Streams producer
│   │   │   │   └── contextStore.ts # NEW: Context snapshot dedup
│   │   │   ├── db/
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── engine/                 # Python processing engine (workers)
│       ├── engine/
│       │   ├── worker.py           # Redis Streams consumer
│       │   ├── aggregation.py
│       │   ├── statistics.py       # Uses pymc/arviz
│       │   ├── funnels.py
│       │   ├── retention.py        # NEW: Data retention enforcement
│       │   ├── pii_scrubber.py     # NEW: Server-side PII scrubbing
│       │   └── health.py
│       ├── requirements.txt
│       └── Dockerfile
│
├── sdks/
│   ├── python/
│   │   └── agentwatch/
│   └── node/
│       └── src/
│
├── tests/
│   └── cross_sdk/              # Cross-SDK consistency tests
│       ├── test_vectors.json
│       └── verify.py
│
├── docker-compose.yml
├── docker-compose.prod.yml     # Production config with multiple engine workers
├── .env.example
└── README.md
```

### 7.2 Docker Compose (Local Dev)

```yaml
version: "3.8"
services:
  web:
    build: ./apps/web
    ports: ["3000:3000"]
    environment:
      - API_URL=http://api:4000
    depends_on: [api]

  api:
    build: ./apps/api
    ports: ["4000:4000"]
    environment:
      - DATABASE_URL=postgresql://agentwatch:agentwatch@postgres:5432/agentwatch
      - REDIS_URL=redis://redis:6379
    depends_on: [postgres, redis]

  # FIX #6: Multiple engine workers for horizontal scaling
  engine:
    build: ./apps/engine
    environment:
      - DATABASE_URL=postgresql://agentwatch:agentwatch@postgres:5432/agentwatch
      - REDIS_URL=redis://redis:6379
      - WORKER_ID=worker-1
    depends_on: [postgres, redis]
    deploy:
      replicas: 2    # Scale up as needed

  postgres:
    image: timescale/timescaledb:latest-pg16
    ports: ["5432:5432"]
    environment:
      - POSTGRES_DB=agentwatch
      - POSTGRES_USER=agentwatch
      - POSTGRES_PASSWORD=agentwatch
    volumes:
      - pgdata:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]

volumes:
  pgdata:
```

---

## 8. Build Phases (Updated)

### Phase 1: Foundation (Week 1-2)
- [ ] Monorepo setup with Docker Compose
- [ ] PostgreSQL schema + TimescaleDB (full v2 schema with all new tables)
- [ ] Express API: event ingestion with dual-key auth
- [ ] Redis Streams job queue setup
- [ ] Python SDK: manual event capture (no auto-instrument yet — moved to Phase 2)
- [ ] Next.js: auth pages, project setup, dual API key generation

### Phase 2: Tracking + Dashboard (Week 3-4)
- [ ] Event explorer page (filterable table)
- [ ] Dashboard overview page (key metrics, charts)
- [ ] Python SDK: auto-instrument OpenAI, Anthropic, LangChain
- [ ] Context diffing in SDK (jsonpatch)
- [ ] Context snapshot deduplication in API
- [ ] Batch ingestion optimization
- [ ] Python engine workers: metric aggregation via Redis Streams

### Phase 3: Replay (Week 5-6)
- [ ] Session list page with filtering/search
- [ ] Replay viewer (timeline + detail panel)
- [ ] Context reconstruction from diffs (client-side)
- [ ] Cost breakdown with parent-child rollup display
- [ ] Agent reasoning display in replay
- [ ] Side-by-side session comparison
- [ ] Share replay links

### Phase 4: Feature Flags — LAUNCH CANDIDATE (Week 7-8)
- [ ] Flag CRUD in Express API
- [ ] Flag management UI with evaluation counts
- [ ] SDK flag evaluation with Redis caching
- [ ] Flag freezing at session start
- [ ] Flag evaluation audit log (table + UI)
- [ ] Rollout percentage + targeting rules
- [ ] Flag payload support
- [ ] **Data retention policy UI**
- [ ] **GDPR deletion request flow**
- [ ] **Onboarding flow + docs**
- [ ] **Landing page**
- [ ] **→ LAUNCH: Show HN, ProductHunt, Reddit**

### Phase 5: A/B Testing (Week 9-10) — Post-Launch
- [ ] Experiment CRUD in Express API
- [ ] Experiment creation UI
- [ ] SDK variant assignment (deterministic SHA-256, cross-SDK tested)
- [ ] Python engine: Bayesian analysis with pymc/arviz
- [ ] Results dashboard with posterior probabilities
- [ ] Auto-stop guard rails
- [ ] Node.js SDK

### Phase 6: Growth (Week 11-12)
- [ ] Funnel analysis
- [ ] Cost analysis page with parent-child rollups
- [ ] PII scrubbing (client-side + server-side)
- [ ] Documentation site
- [ ] Integration guides (LangGraph, CrewAI, Autogen)

**DESCOPED from MVP (build only if demand signals):**
- Anomaly detection (was in v1 Phase 6 — cut per review recommendation)
- Real-time live replay via WebSocket (nice-to-have, not core)

---

## 9. Naming & Positioning

**Product Name:** AgentWatch

**Tagline:** "PostHog for AI Agents"

**Positioning:**
- PostHog tracks user behavior → AgentWatch tracks agent behavior
- Datadog monitors infrastructure → AgentWatch monitors agent decisions
- LaunchDarkly manages feature flags → AgentWatch manages agent flags

---

## 10. Competitive Differentiation

| Competitor | What They Do | What AgentWatch Does Differently |
|-----------|-------------|----------------------------------|
| LangSmith | LLM tracing & eval (expanding beyond LangChain) | Framework-agnostic + flags + A/B + replay + GDPR |
| Langfuse | Open-source LLM observability | We add flags + A/B testing (Langfuse lacks both) |
| Arize Phoenix | ML observability | Agent-specific, not generic ML |
| Helicone | LLM API proxy/logging | Full platform, not just logging |
| Braintrust | LLM eval & scoring | We add flags + A/B + replay, not just evals |
| PostHog | Web/product analytics | Purpose-built for agents, not web apps |
| Arga Labs | Validates coding agent output | We observe ALL agents, not just code agents |

**Key differentiator:** Nobody combines agent tracking + session replay + feature flags + A/B testing + GDPR compliance in one platform.

**Langfuse is the closest competitor** — open-source, framework-agnostic, growing fast. But they lack feature flags and A/B testing. Our flags + experimentation modules are the wedge that separates us.

---

## 11. Summary of All Fixes Applied

| Fix # | Issue | Resolution |
|-------|-------|------------|
| 1 | Missing database indexes | Added 7 new indexes for replay, cost, error, and audit queries |
| 2 | Context snapshots blow up storage | Implemented context diffing (jsonpatch) + dedup snapshot table |
| 3 | Flag race condition mid-session | Flag freezing at session start + evaluation audit log |
| 4 | A/B hash algorithm unspecified | SHA-256 with salt, cross-SDK test vectors |
| 5 | No parent-child cost rollup | parent_session_id + is_cached fields + cost breakdown UI |
| 6 | Python engine single point of failure | Redis Streams job queue + horizontally scalable workers |
| 7 | API key security | Dual key system: publishable (aw_pub_) + secret (aw_sec_) |
| 8 | No GDPR/data retention | Retention policies table, PII scrubbing, deletion requests |
| Bonus | LangSmith competitive claim | Corrected — they're expanding beyond LangChain. Added Langfuse. |
| Bonus | Anomaly detection | Descoped from MVP — not core, build only on demand |
| Bonus | Launch timing | Launch after Phase 4, not Phase 6 — validate demand earlier |

---

*This is a living document. Architecture decisions may evolve as we build and learn.*
