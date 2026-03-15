import json
import logging
import threading
import time
import redis as redis_lib

from engine.config import REDIS_URL, WORKER_ID
from engine.aggregation import aggregate_session
from engine.retention import enforce_retention, process_deletion
from engine.safety_analyzer import analyze_session_safety

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(name)s] %(levelname)s: %(message)s")
logger = logging.getLogger("agentwatch.worker")

STREAMS = {
    "agentwatch:jobs:aggregation": "agentwatch-engine-aggregation",
    "agentwatch:jobs:statistics": "agentwatch-engine-statistics",
    "agentwatch:jobs:maintenance": "agentwatch-engine-maintenance",
}

CONSUMER_GROUP = "agentwatch-engine"


def create_consumer_groups(r: redis_lib.Redis) -> None:
    """Create consumer groups, ignoring if they already exist."""
    for stream, group in STREAMS.items():
        try:
            r.xgroup_create(stream, group, id="0", mkstream=True)
            logger.info(f"Created consumer group {group} for stream {stream}")
        except redis_lib.exceptions.ResponseError as e:
            if "BUSYGROUP" in str(e):
                pass  # Group already exists
            else:
                raise


def handle_job(stream: str, job_type: str, payload: dict) -> bool:
    """Dispatch a job to the appropriate handler. Returns True on success."""
    logger.info(f"Processing job: stream={stream}, type={job_type}")

    try:
        if job_type == "aggregate_session":
            aggregate_session(payload["session_id"])
        elif job_type == "enforce_retention":
            enforce_retention(payload["project_id"])
        elif job_type == "process_deletion":
            process_deletion(payload["deletion_request_id"])
        elif job_type == "analyze_safety":
            analyze_session_safety(payload["session_id"])
        elif job_type == "analyze_say_do":
            from engine.detectors.say_do_divergence import SayDoDivergenceDetector
            analyze_session_safety(payload["session_id"])
        else:
            logger.warning(f"Unknown job type: {job_type}")
            return True  # ACK unknown jobs to avoid infinite retry
        return True
    except Exception as e:
        logger.error(f"Job failed: {job_type} — {e}", exc_info=True)
        return False


def consume_stream(r: redis_lib.Redis, stream: str, group: str) -> None:
    """Continuously consume from a Redis Stream."""
    consumer_name = f"{WORKER_ID}-{stream.split(':')[-1]}"

    while True:
        try:
            results = r.xreadgroup(
                group, consumer_name, {stream: ">"}, count=10, block=5000
            )

            if not results:
                continue

            for stream_name, messages in results:
                for msg_id, data in messages:
                    try:
                        # data is a dict of bytes
                        job_type = data.get(b"type", data.get("type", b"")).decode() if isinstance(data.get(b"type", data.get("type", b"")), bytes) else data.get("type", "")
                        payload_raw = data.get(b"payload", data.get("payload", b"{}"))
                        if isinstance(payload_raw, bytes):
                            payload_raw = payload_raw.decode()
                        payload = json.loads(payload_raw)

                        success = handle_job(stream_name if isinstance(stream_name, str) else stream_name.decode(), job_type, payload)

                        if success:
                            r.xack(stream, group, msg_id)
                        else:
                            logger.warning(f"Job failed, NOT acking message {msg_id} for retry")
                    except Exception as e:
                        logger.error(f"Failed to process message {msg_id}: {e}", exc_info=True)

        except redis_lib.exceptions.ConnectionError:
            logger.warning("Redis connection lost, reconnecting in 5s...")
            time.sleep(5)
        except Exception as e:
            logger.error(f"Consumer error: {e}", exc_info=True)
            time.sleep(1)


def run_health_server() -> None:
    """Run the FastAPI health endpoint in a background thread."""
    import uvicorn
    from engine.health import app
    uvicorn.run(app, host="0.0.0.0", port=8001, log_level="warning")


def main() -> None:
    logger.info(f"Starting AgentWatch Engine Worker: {WORKER_ID}")

    r = redis_lib.from_url(REDIS_URL, decode_responses=False)
    create_consumer_groups(r)

    # Start health server in background
    health_thread = threading.Thread(target=run_health_server, daemon=True)
    health_thread.start()

    # Start consumer threads for each stream
    threads = []
    for stream, group in STREAMS.items():
        t = threading.Thread(target=consume_stream, args=(r, stream, group), daemon=True)
        t.start()
        threads.append(t)
        logger.info(f"Started consumer for {stream}")

    # Keep main thread alive
    try:
        while True:
            time.sleep(60)
    except KeyboardInterrupt:
        logger.info("Shutting down worker...")


if __name__ == "__main__":
    main()
