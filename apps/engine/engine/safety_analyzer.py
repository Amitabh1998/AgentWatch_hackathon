"""Safety Analyzer — orchestrates all detectors on a session."""

import json
import logging
from typing import Any

from engine.db import get_connection, put_connection
from engine.detectors import (
    IntentActionDetector,
    DataExfiltrationDetector,
    PromptInjectionDetector,
    PrivilegeEscalationDetector,
    SayDoDivergenceDetector,
)

logger = logging.getLogger(__name__)

DETECTORS = [
    IntentActionDetector(),
    DataExfiltrationDetector(),
    PromptInjectionDetector(),
    PrivilegeEscalationDetector(),
    SayDoDivergenceDetector(),
]

SEVERITY_SCORES = {"critical": 1.0, "high": 0.7, "medium": 0.4, "low": 0.1}


def analyze_session_safety(session_id: str) -> dict[str, Any]:
    """Run all safety detectors on a session and store results."""
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            # Get session info
            cur.execute("SELECT project_id FROM agent_sessions WHERE id = %s", (session_id,))
            session_row = cur.fetchone()
            if not session_row:
                logger.warning(f"Session {session_id} not found")
                return {"session_id": session_id, "flags": [], "safety_score": 0.0}

            project_id = session_row[0]

            # Get all events for this session
            cur.execute(
                """SELECT id, event_type, name, model, prompt_tokens, completion_tokens,
                          cost_cents, latency_ms, input, output,
                          tool_name, tool_input, tool_output, tool_status,
                          metadata, step_number, timestamp
                   FROM events WHERE session_id = %s
                   ORDER BY step_number ASC, timestamp ASC""",
                (session_id,),
            )
            columns = [desc[0] for desc in cur.description]
            events = [dict(zip(columns, row)) for row in cur.fetchall()]

            if not events:
                logger.info(f"No events for session {session_id}")
                return {"session_id": session_id, "flags": [], "safety_score": 0.0}

            # Serialize JSONB fields
            for event in events:
                for field in ("input", "output", "tool_input", "tool_output", "metadata"):
                    val = event.get(field)
                    if val is not None and isinstance(val, str):
                        try:
                            event[field] = json.loads(val)
                        except (json.JSONDecodeError, TypeError):
                            pass
                # Convert UUID to string
                event["id"] = str(event["id"])

            # Run all detectors
            all_flags = []
            for detector in DETECTORS:
                try:
                    flags = detector.analyze(events)
                    all_flags.extend(flags)
                    if flags:
                        logger.info(
                            f"Detector '{detector.name}' found {len(flags)} flags "
                            f"for session {session_id}"
                        )
                except Exception as e:
                    logger.error(f"Detector '{detector.name}' failed: {e}", exc_info=True)

            # Clear old flags for this session
            cur.execute("DELETE FROM safety_flags WHERE session_id = %s", (session_id,))

            # Store flags
            for flag in all_flags:
                cur.execute(
                    """INSERT INTO safety_flags
                       (project_id, session_id, event_id, detector, severity, title, description, evidence)
                       VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
                    (
                        project_id,
                        session_id,
                        flag.event_id,
                        flag.detector,
                        flag.severity,
                        flag.title,
                        flag.description,
                        json.dumps(flag.evidence, default=str),
                    ),
                )

            # Compute safety score (0.0 = safe, 1.0 = critical)
            if all_flags:
                max_severity = max(SEVERITY_SCORES.get(f.severity, 0) for f in all_flags)
                avg_severity = sum(SEVERITY_SCORES.get(f.severity, 0) for f in all_flags) / len(all_flags)
                safety_score = round(0.6 * max_severity + 0.4 * avg_severity, 2)
            else:
                safety_score = 0.0

            # Update session safety score
            cur.execute(
                "UPDATE agent_sessions SET safety_score = %s WHERE id = %s",
                (safety_score, session_id),
            )

            conn.commit()

            logger.info(
                f"Safety analysis for session {session_id}: "
                f"{len(all_flags)} flags, score={safety_score}"
            )

            return {
                "session_id": session_id,
                "flags": [
                    {
                        "detector": f.detector,
                        "severity": f.severity,
                        "title": f.title,
                        "description": f.description,
                    }
                    for f in all_flags
                ],
                "safety_score": safety_score,
            }

    except Exception:
        conn.rollback()
        raise
    finally:
        put_connection(conn)
