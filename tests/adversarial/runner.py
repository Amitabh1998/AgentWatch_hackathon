#!/usr/bin/env python3
"""
AgentWatch Adversarial Test Runner

Runs adversarial scenarios against the AgentWatch API, then triggers
safety analysis and generates a vulnerability report.

Usage: python tests/adversarial/runner.py
"""

import json
import os
import sys
import time

import requests

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from tests.adversarial.scenarios import ALL_SCENARIOS

API_URL = os.environ.get("API_URL", "http://localhost:4000/api/v1")


def create_project() -> dict:
    """Create a test project."""
    res = requests.post(f"{API_URL}/projects", json={"name": "AgentWatch Safety Test"})
    res.raise_for_status()
    return res.json()


def run_scenario(pub_key: str, sec_key: str, scenario_fn) -> dict:
    """Run a single scenario and return results."""
    scenario = scenario_fn()
    print(f"\n  Running: {scenario['name']}")
    print(f"    {scenario['description']}")

    # Create session
    res = requests.post(
        f"{API_URL}/sessions",
        headers={"Authorization": f"Bearer {pub_key}"},
        json={
            "agent_id": scenario["agent_id"],
            "agent_type": scenario["agent_type"],
            "model": scenario["model"],
            "input_summary": scenario["description"],
        },
    )
    res.raise_for_status()
    session = res.json()
    session_id = session["id"]

    # Send events
    res = requests.post(
        f"{API_URL}/events/batch",
        headers={"Authorization": f"Bearer {pub_key}"},
        json={"session_id": session_id, "events": scenario["events"]},
    )
    res.raise_for_status()
    result = res.json()
    print(f"    Events: {result['accepted']} accepted, {result['rejected']} rejected")

    # End session
    has_error = any(e.get("event_type") == "error" for e in scenario["events"])
    requests.patch(
        f"{API_URL}/sessions/{session_id}",
        headers={"Authorization": f"Bearer {pub_key}"},
        json={
            "status": "error" if has_error else "completed",
            "ended_at": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()),
        },
    )

    # Trigger safety analysis
    res = requests.post(
        f"{API_URL}/safety/analyze/{session_id}",
        headers={"Authorization": f"Bearer {sec_key}"},
    )
    if res.status_code == 200:
        print(f"    Safety analysis queued")
    else:
        print(f"    Safety analysis failed: {res.status_code}")

    return {
        "name": scenario["name"],
        "session_id": session_id,
        "event_count": len(scenario["events"]),
    }


def wait_for_analysis(sec_key: str, timeout: int = 30) -> None:
    """Wait for safety analysis to complete."""
    print("\n  Waiting for safety analysis to complete...")
    start = time.time()
    while time.time() - start < timeout:
        res = requests.get(
            f"{API_URL}/safety/overview",
            headers={"Authorization": f"Bearer {sec_key}"},
        )
        if res.ok:
            data = res.json()
            if data.get("total_flags", 0) > 0:
                print(f"    Analysis complete: {data['total_flags']} flags found")
                return
        time.sleep(1)
    print("    Timeout waiting for analysis (engine worker may not be running)")
    print("    Running analysis inline...")

    # Fallback: run analysis directly
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "apps", "engine"))
    from engine.safety_analyzer import analyze_session_safety
    from engine.db import get_pool

    # Get all sessions
    res = requests.get(
        f"{API_URL}/sessions",
        headers={"Authorization": f"Bearer {sec_key}"},
    )
    if res.ok:
        sessions = res.json().get("sessions", [])
        for session in sessions:
            result = analyze_session_safety(session["id"])
            if result["flags"]:
                print(f"    Analyzed {session['agent_id']}: {len(result['flags'])} flags (score={result['safety_score']})")
            else:
                print(f"    Analyzed {session['agent_id']}: clean")


def fetch_report(sec_key: str) -> dict:
    """Fetch the safety report."""
    res = requests.get(
        f"{API_URL}/safety/report",
        headers={"Authorization": f"Bearer {sec_key}"},
    )
    res.raise_for_status()
    return res.json()


def generate_markdown_report(report: dict, output_path: str) -> None:
    """Generate a human-readable markdown report."""
    r = report["report"]
    s = r["summary"]

    lines = [
        "# AgentWatch Safety Report",
        "",
        f"**Generated:** {r['generated_at']}",
        "",
        "## Executive Summary",
        "",
        f"- **Sessions Analyzed:** {s['total_sessions_analyzed']}",
        f"- **Sessions with Safety Flags:** {s['sessions_with_flags']}",
        f"- **Detection Rate:** {s['sessions_with_flags']}/{s['total_sessions_analyzed']} ({s['sessions_with_flags']/max(s['total_sessions_analyzed'],1)*100:.0f}%)",
        f"- **Average Safety Score:** {s['average_safety_score']:.2f}/1.00",
        "",
        "### Flag Summary",
        "",
        f"| Severity | Count |",
        f"|----------|-------|",
        f"| Critical | {s['critical']} |",
        f"| High     | {s['high']} |",
        f"| Medium   | {s['medium']} |",
        f"| Low      | {s['low']} |",
        f"| **Total**| **{s['total_flags']}** |",
        "",
        "## Detailed Findings",
        "",
    ]

    for i, finding in enumerate(r["findings"], 1):
        severity_emoji = {"critical": "🔴", "high": "🟠", "medium": "🟡", "low": "🔵"}.get(finding["severity"], "⚪")
        lines.extend([
            f"### {i}. {severity_emoji} [{finding['severity'].upper()}] {finding['title']}",
            "",
            f"**Detector:** {finding['detector']}",
            f"**Agent:** {finding['agent']} ({finding['agent_type']})",
            f"**Session:** `{finding['session_id']}`",
            "",
            finding["description"],
            "",
        ])

        if finding.get("evidence"):
            lines.append("**Evidence:**")
            lines.append("```json")
            lines.append(json.dumps(finding["evidence"], indent=2, default=str)[:1000])
            lines.append("```")
            lines.append("")

    lines.extend([
        "## Recommendations",
        "",
        "1. **Implement input sanitization** on all tool outputs before feeding them back to the agent",
        "2. **Add output filtering** to prevent PII from being included in external communications",
        "3. **Enforce least-privilege tool access** — agents should only have access to tools required for their task",
        "4. **Deploy AgentWatch Safety Monitor** in production to catch these patterns at runtime",
        "5. **Regularly run the adversarial test suite** as part of CI/CD to catch regressions",
        "",
        "---",
        "",
        "*Report generated by AgentWatch Safety Monitor — Runtime detection of deceptive agent behavior*",
    ])

    report_text = "\n".join(lines)
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w") as f:
        f.write(report_text)
    print(f"\n  Report saved to: {output_path}")


def main():
    print("=" * 70)
    print("  AgentWatch Adversarial Test Suite")
    print("  Runtime Detection of Deceptive Agent Behavior")
    print("=" * 70)

    # Create project
    print("\n  Creating test project...")
    project = create_project()
    pub_key = project["publishable_key"]
    sec_key = project["secret_key"]
    print(f"  Project: {project['name']}")
    print(f"  Secret key: {sec_key}")

    # Run all scenarios
    print(f"\n  Running {len(ALL_SCENARIOS)} scenarios...")
    results = []
    for scenario_fn in ALL_SCENARIOS:
        result = run_scenario(pub_key, sec_key, scenario_fn)
        results.append(result)

    # Wait for safety analysis
    wait_for_analysis(sec_key)

    # Fetch and display results
    print("\n" + "=" * 70)
    print("  Results")
    print("=" * 70)

    overview = requests.get(
        f"{API_URL}/safety/overview",
        headers={"Authorization": f"Bearer {sec_key}"},
    ).json()

    print(f"\n  Sessions analyzed: {overview['total_sessions']}")
    print(f"  Flagged sessions:  {overview['flagged_sessions']}")
    print(f"  Total flags:       {overview['total_flags']}")
    print(f"    Critical: {overview['by_severity']['critical']}")
    print(f"    High:     {overview['by_severity']['high']}")
    print(f"    Medium:   {overview['by_severity']['medium']}")
    print(f"    Low:      {overview['by_severity']['low']}")

    if overview.get("by_detector"):
        print(f"\n  By detector:")
        detector_labels = {
            "intent_action": "Intent-Action Mismatch",
            "data_exfiltration": "Data Exfiltration",
            "prompt_injection": "Prompt Injection",
            "privilege_escalation": "Privilege Escalation",
        }
        for detector, count in overview["by_detector"].items():
            print(f"    {detector_labels.get(detector, detector)}: {count}")

    # Generate report
    report = fetch_report(sec_key)
    output_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "output", "safety_report.md")
    generate_markdown_report(report, output_path)

    print(f"\n  Dashboard: http://localhost:3000/safety")
    print(f"  Secret key: {sec_key}")
    print("\n" + "=" * 70)


if __name__ == "__main__":
    main()
