import logging

from engine.db import get_connection, put_connection

logger = logging.getLogger(__name__)


def enforce_retention(project_id: str) -> None:
    """Delete data older than retention policy allows."""
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM data_retention_policies WHERE project_id = %s",
                (project_id,),
            )
            policy = cur.fetchone()
            if not policy:
                return

            # policy columns: id, project_id, event_retention_days, session_retention_days,
            # context_retention_days, auto_scrub_pii, scrub_fields, pii_patterns, created_at, updated_at
            event_days = policy[2]
            session_days = policy[3]
            context_days = policy[4]

            # Delete old events
            cur.execute(
                """
                DELETE FROM events
                WHERE project_id = %s AND timestamp < NOW() - INTERVAL '%s days'
                """,
                (project_id, event_days),
            )
            logger.info(f"Deleted {cur.rowcount} expired events for project {project_id}")

            # Delete old context snapshots
            cur.execute(
                """
                DELETE FROM context_snapshots
                WHERE project_id = %s AND created_at < NOW() - INTERVAL '%s days'
                AND hash NOT IN (SELECT DISTINCT context_snapshot_hash FROM events WHERE context_snapshot_hash IS NOT NULL)
                """,
                (project_id, context_days),
            )

            # Delete old sessions (only completed ones)
            cur.execute(
                """
                DELETE FROM agent_sessions
                WHERE project_id = %s AND status != 'active'
                AND started_at < NOW() - INTERVAL '%s days'
                AND id NOT IN (SELECT DISTINCT session_id FROM events)
                """,
                (project_id, session_days),
            )

            conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        put_connection(conn)


def process_deletion(deletion_request_id: str) -> None:
    """Process a GDPR deletion request."""
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM deletion_requests WHERE id = %s",
                (deletion_request_id,),
            )
            request = cur.fetchone()
            if not request:
                return

            # request columns: id, project_id, request_type, target_identifier, status, requested_at, completed_at
            project_id = request[1]
            request_type = request[2]
            target = request[3]

            cur.execute(
                "UPDATE deletion_requests SET status = 'processing' WHERE id = %s",
                (deletion_request_id,),
            )

            if request_type == "session":
                cur.execute("DELETE FROM events WHERE session_id = %s AND project_id = %s", (target, project_id))
                cur.execute("DELETE FROM flag_evaluation_logs WHERE session_id = %s", (target,))
                cur.execute("DELETE FROM agent_sessions WHERE id = %s AND project_id = %s", (target, project_id))
            elif request_type == "agent_id":
                cur.execute(
                    """
                    DELETE FROM events WHERE session_id IN
                    (SELECT id FROM agent_sessions WHERE agent_id = %s AND project_id = %s)
                    """,
                    (target, project_id),
                )
                cur.execute(
                    """
                    DELETE FROM flag_evaluation_logs WHERE session_id IN
                    (SELECT id FROM agent_sessions WHERE agent_id = %s AND project_id = %s)
                    """,
                    (target, project_id),
                )
                cur.execute("DELETE FROM agent_sessions WHERE agent_id = %s AND project_id = %s", (target, project_id))

            cur.execute(
                "UPDATE deletion_requests SET status = 'completed', completed_at = NOW() WHERE id = %s",
                (deletion_request_id,),
            )
            conn.commit()
            logger.info(f"Processed deletion request {deletion_request_id}")
    except Exception:
        conn.rollback()
        cur.execute(
            "UPDATE deletion_requests SET status = 'failed' WHERE id = %s",
            (deletion_request_id,),
        )
        conn.commit()
        raise
    finally:
        put_connection(conn)
