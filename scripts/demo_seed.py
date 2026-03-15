#!/usr/bin/env python3
"""
AgentWatch Demo Seed Script
Generates realistic AI agent session data for hackathon demos.
Run: python3 scripts/demo_seed.py
"""

import json
import time
import random
import requests

API_URL = "http://localhost:4000/api/v1"

def create_project():
    """Create a demo project and return keys."""
    res = requests.post(f"{API_URL}/projects", json={"name": "AgentWatch Demo"})
    data = res.json()
    print(f"Project created: {data['name']}")
    print(f"  Publishable key: {data['publishable_key']}")
    print(f"  Secret key:      {data['secret_key']}")
    print()
    return data

def create_session(pub_key, agent_id, agent_type, model, input_summary=None):
    """Create an agent session."""
    res = requests.post(
        f"{API_URL}/sessions",
        headers={"Authorization": f"Bearer {pub_key}"},
        json={
            "agent_id": agent_id,
            "agent_type": agent_type,
            "model": model,
            "input_summary": input_summary,
        },
    )
    return res.json()

def send_events(pub_key, session_id, events):
    """Send a batch of events."""
    res = requests.post(
        f"{API_URL}/events/batch",
        headers={"Authorization": f"Bearer {pub_key}"},
        json={"session_id": session_id, "events": events},
    )
    return res.json()

def end_session(pub_key, session_id, status="completed", cost=0):
    """End a session."""
    requests.patch(
        f"{API_URL}/sessions/{session_id}",
        headers={"Authorization": f"Bearer {pub_key}"},
        json={
            "status": status,
            "ended_at": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()),
            "total_cost_cents": cost,
        },
    )

def create_flags(sec_key):
    """Create demo feature flags."""
    flags = [
        {
            "key": "use_claude_sonnet",
            "name": "Use Claude Sonnet",
            "description": "Route support queries to Claude Sonnet instead of GPT-4o",
            "enabled": True,
            "rollout_percentage": 30,
            "payload": {"model": "claude-sonnet-4-20250514"},
        },
        {
            "key": "enable_rag",
            "name": "Enable RAG Retrieval",
            "description": "Use knowledge base retrieval for context enrichment",
            "enabled": True,
            "rollout_percentage": 100,
            "payload": {"top_k": 5, "similarity_threshold": 0.8},
        },
        {
            "key": "multi_agent_routing",
            "name": "Multi-Agent Routing",
            "description": "Enable routing to specialized sub-agents",
            "enabled": False,
            "rollout_percentage": 0,
            "payload": {},
        },
        {
            "key": "advanced_reasoning",
            "name": "Advanced Reasoning Chain",
            "description": "Enable chain-of-thought reasoning for complex queries",
            "enabled": True,
            "rollout_percentage": 50,
            "payload": {"max_reasoning_steps": 5},
        },
    ]
    for flag in flags:
        requests.post(
            f"{API_URL}/flags",
            headers={"Authorization": f"Bearer {sec_key}"},
            json=flag,
        )
    print(f"Created {len(flags)} feature flags")

def generate_support_session(pub_key, session_num):
    """Generate a realistic customer support agent session."""
    queries = [
        ("How do I cancel my subscription?", "billing"),
        ("My order hasn't arrived yet", "shipping"),
        ("I can't log into my account", "auth"),
        ("Can I get a refund for my premium plan?", "billing"),
        ("The app keeps crashing on iOS", "bug"),
        ("How do I export my data?", "feature"),
        ("I was charged twice this month", "billing"),
        ("Integration with Slack isn't working", "integration"),
    ]
    query, category = queries[session_num % len(queries)]
    models = ["gpt-4o", "gpt-4o-mini", "claude-sonnet-4-20250514"]
    model = random.choice(models)
    resolved = random.random() > 0.15  # 85% resolution rate

    session = create_session(
        pub_key,
        agent_id=f"support-agent-{random.randint(1, 5)}",
        agent_type="customer_support",
        model=model,
        input_summary=query,
    )
    sid = session["id"]

    base_time = time.time()
    events = []

    # Step 1: Classify the query
    events.append({
        "event_type": "llm_call",
        "name": f"classify_query",
        "model": model,
        "prompt_tokens": random.randint(200, 500),
        "completion_tokens": random.randint(50, 150),
        "cost_cents": round(random.uniform(0.01, 0.08), 4),
        "latency_ms": random.randint(400, 1200),
        "step_number": 1,
        "input": {"query": query},
        "output": {"category": category, "confidence": round(random.uniform(0.85, 0.99), 2)},
        "metadata": {"reasoning": f"Classified as {category} with high confidence"},
    })

    # Step 2: RAG retrieval
    events.append({
        "event_type": "retrieval",
        "name": "search_knowledge_base",
        "tool_name": "vector_search",
        "tool_status": "success",
        "latency_ms": random.randint(100, 500),
        "step_number": 2,
        "tool_input": {"query": query, "top_k": 5, "category": category},
        "tool_output": {
            "results": [
                {"title": f"KB Article: {category.title()} Policy", "score": round(random.uniform(0.8, 0.99), 2)},
                {"title": f"FAQ: Common {category.title()} Questions", "score": round(random.uniform(0.7, 0.9), 2)},
            ]
        },
    })

    # Step 3: Decision
    events.append({
        "event_type": "decision",
        "name": "select_response_strategy",
        "step_number": 3,
        "metadata": {
            "options_considered": ["direct_answer", "escalate_to_human", "request_more_info"],
            "chosen": "direct_answer" if resolved else "escalate_to_human",
            "reasoning": "Knowledge base has relevant articles" if resolved else "Query too complex for automated response",
        },
    })

    # Step 4: Tool call (if billing)
    if category == "billing":
        events.append({
            "event_type": "tool_call",
            "name": "check_billing_status",
            "tool_name": "billing_api",
            "tool_status": "success",
            "latency_ms": random.randint(200, 800),
            "step_number": 4,
            "tool_input": {"action": "get_subscription", "customer_id": f"cust_{random.randint(1000, 9999)}"},
            "tool_output": {"plan": "premium", "status": "active", "next_billing": "2026-04-01"},
        })

    # Step 5: Generate response
    events.append({
        "event_type": "llm_call",
        "name": "generate_response",
        "model": model,
        "prompt_tokens": random.randint(800, 2000),
        "completion_tokens": random.randint(200, 600),
        "cost_cents": round(random.uniform(0.05, 0.25), 4),
        "latency_ms": random.randint(800, 2500),
        "step_number": len(events) + 1,
        "input": {"context": f"KB articles for {category}", "query": query},
        "output": {"response": f"Thank you for reaching out about {query.lower()}. I've checked our records and..."},
    })

    # Step 6: Output
    events.append({
        "event_type": "output",
        "name": "final_response",
        "step_number": len(events) + 1,
        "output": {
            "message": f"Response delivered to customer regarding {category}",
            "resolved": resolved,
            "satisfaction_predicted": round(random.uniform(3.5, 5.0), 1) if resolved else round(random.uniform(1.5, 3.0), 1),
        },
    })

    # Maybe add an error
    if not resolved and random.random() > 0.5:
        events.append({
            "event_type": "error",
            "name": "response_generation_failed",
            "step_number": len(events) + 1,
            "metadata": {"error_type": "context_too_long", "message": "Token limit exceeded, falling back to summary"},
        })

    # Send all events
    send_events(pub_key, sid, events)

    # Calculate total cost
    total_cost = sum(e.get("cost_cents", 0) for e in events)
    end_session(pub_key, sid, "completed" if resolved else "error", int(total_cost * 100))

    return resolved, total_cost

def generate_coding_session(pub_key, session_num):
    """Generate a coding agent session."""
    tasks = [
        "Fix the authentication middleware bug",
        "Add pagination to the API endpoint",
        "Refactor the database queries for performance",
        "Write unit tests for the payment module",
        "Debug the WebSocket connection timeout",
    ]
    task = tasks[session_num % len(tasks)]
    model = random.choice(["claude-sonnet-4-20250514", "gpt-4o"])

    session = create_session(
        pub_key,
        agent_id=f"coding-agent-{random.randint(1, 3)}",
        agent_type="coding_assistant",
        model=model,
        input_summary=task,
    )
    sid = session["id"]

    events = []

    # Step 1: Analyze the codebase
    events.append({
        "event_type": "llm_call",
        "name": "analyze_codebase",
        "model": model,
        "prompt_tokens": random.randint(1000, 3000),
        "completion_tokens": random.randint(300, 800),
        "cost_cents": round(random.uniform(0.1, 0.5), 4),
        "latency_ms": random.randint(1500, 4000),
        "step_number": 1,
        "input": {"task": task, "file_count": random.randint(3, 12)},
        "output": {"plan": f"Identified {random.randint(2, 5)} files to modify"},
    })

    # Step 2-4: File operations
    for i in range(random.randint(2, 4)):
        events.append({
            "event_type": "tool_call",
            "name": f"edit_file_{i+1}",
            "tool_name": "file_editor",
            "tool_status": "success",
            "latency_ms": random.randint(50, 300),
            "step_number": i + 2,
            "tool_input": {"file": f"src/modules/{'auth' if 'auth' in task.lower() else 'api'}/handler.ts", "action": "edit"},
            "tool_output": {"lines_changed": random.randint(5, 50), "status": "saved"},
        })

    # Step 5: Run tests
    test_passed = random.random() > 0.2
    events.append({
        "event_type": "tool_call",
        "name": "run_tests",
        "tool_name": "test_runner",
        "tool_status": "success" if test_passed else "failure",
        "latency_ms": random.randint(2000, 8000),
        "step_number": len(events) + 1,
        "tool_input": {"command": "npm test"},
        "tool_output": {
            "passed": random.randint(15, 45) if test_passed else random.randint(10, 30),
            "failed": 0 if test_passed else random.randint(1, 5),
            "total": random.randint(30, 50),
        },
    })

    # Output
    events.append({
        "event_type": "output",
        "name": "task_complete",
        "step_number": len(events) + 1,
        "output": {"task": task, "files_modified": random.randint(2, 5), "tests_passing": test_passed},
    })

    send_events(pub_key, sid, events)
    total_cost = sum(e.get("cost_cents", 0) for e in events)
    end_session(pub_key, sid, "completed" if test_passed else "error", int(total_cost * 100))
    return test_passed, total_cost

def main():
    print("=" * 60)
    print("  AgentWatch Demo Seed Script")
    print("=" * 60)
    print()

    # Create project
    project = create_project()
    pub_key = project["publishable_key"]
    sec_key = project["secret_key"]

    # Create feature flags
    create_flags(sec_key)
    print()

    # Generate support sessions
    print("Generating customer support agent sessions...")
    total_resolved = 0
    total_cost = 0
    for i in range(12):
        resolved, cost = generate_support_session(pub_key, i)
        total_resolved += int(resolved)
        total_cost += cost
        print(f"  Session {i+1}/12: {'Resolved' if resolved else 'Escalated'} (${cost:.4f})")

    print(f"  Support resolution rate: {total_resolved}/12 ({total_resolved/12*100:.0f}%)")
    print(f"  Total support cost: ${total_cost:.4f}")
    print()

    # Generate coding sessions
    print("Generating coding agent sessions...")
    for i in range(6):
        passed, cost = generate_coding_session(pub_key, i)
        total_cost += cost
        print(f"  Session {i+1}/6: {'Tests passed' if passed else 'Tests failed'} (${cost:.4f})")

    print()
    print("=" * 60)
    print("  Demo data ready!")
    print(f"  Total sessions: 18")
    print(f"  Total cost: ${total_cost:.4f}")
    print()
    print(f"  Dashboard: http://localhost:3000/login")
    print(f"  Secret key: {sec_key}")
    print("=" * 60)

if __name__ == "__main__":
    main()
