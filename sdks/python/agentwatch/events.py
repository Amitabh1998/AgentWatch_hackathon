import threading
import time
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from agentwatch.transport import Transport


class EventBuffer:
    """Batches events and flushes every 5 seconds or 20 events."""

    FLUSH_INTERVAL = 5.0
    FLUSH_SIZE = 20

    def __init__(self, transport: "Transport"):
        self._transport = transport
        self._buffers: dict[str, list[dict[str, Any]]] = {}  # session_id -> events
        self._lock = threading.Lock()
        self._timer: threading.Timer | None = None
        self._running = True
        self._start_timer()

    def add(self, session_id: str, event: dict[str, Any]) -> None:
        with self._lock:
            if session_id not in self._buffers:
                self._buffers[session_id] = []
            self._buffers[session_id].append(event)

            if len(self._buffers[session_id]) >= self.FLUSH_SIZE:
                self._flush_session(session_id)

    def flush_all(self) -> None:
        with self._lock:
            for session_id in list(self._buffers.keys()):
                self._flush_session(session_id)

    def _flush_session(self, session_id: str) -> None:
        """Flush events for a session. Must be called with lock held."""
        events = self._buffers.pop(session_id, [])
        if not events:
            return

        try:
            self._transport.post(
                "/api/v1/events/batch",
                {"session_id": session_id, "events": events},
            )
        except Exception as e:
            # Re-add events to buffer on failure
            if session_id not in self._buffers:
                self._buffers[session_id] = []
            self._buffers[session_id] = events + self._buffers[session_id]
            print(f"[agentwatch] Failed to flush events: {e}")

    def _start_timer(self) -> None:
        if not self._running:
            return
        self._timer = threading.Timer(self.FLUSH_INTERVAL, self._on_timer)
        self._timer.daemon = True
        self._timer.start()

    def _on_timer(self) -> None:
        self.flush_all()
        self._start_timer()

    def shutdown(self) -> None:
        self._running = False
        if self._timer:
            self._timer.cancel()
        self.flush_all()
