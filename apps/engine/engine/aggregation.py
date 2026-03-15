import logging

from engine.db import get_connection, put_connection

logger = logging.getLogger(__name__)


def aggregate_session(session_id: str) -> None:
    """Compute session totals from events and update the session record."""
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    COALESCE(SUM(COALESCE(prompt_tokens, 0) + COALESCE(completion_tokens, 0)), 0) as total_tokens,
                    COALESCE(SUM(cost_cents), 0) as total_cost_cents,
                    COALESCE(SUM(latency_ms), 0) as total_latency_ms,
                    COUNT(*) as total_steps
                FROM events
                WHERE session_id = %s
                """,
                (session_id,),
            )
            row = cur.fetchone()
            if not row:
                return

            total_tokens, total_cost_cents, total_latency_ms, total_steps = row

            cur.execute(
                """
                UPDATE agent_sessions
                SET total_tokens = %s, total_cost_cents = %s,
                    total_latency_ms = %s, total_steps = %s
                WHERE id = %s
                """,
                (int(total_tokens), float(total_cost_cents), int(total_latency_ms), int(total_steps), session_id),
            )

            # Roll up cost to parent session if applicable
            cur.execute(
                "SELECT parent_session_id FROM agent_sessions WHERE id = %s",
                (session_id,),
            )
            parent_row = cur.fetchone()
            if parent_row and parent_row[0]:
                # Re-aggregate parent
                aggregate_session(parent_row[0])

            conn.commit()
            logger.info(f"Aggregated session {session_id}: tokens={total_tokens}, cost={total_cost_cents}")
    except Exception:
        conn.rollback()
        raise
    finally:
        put_connection(conn)
