import json
import threading
import time
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from agentwatch.transport import Transport


class FlagManager:
    """Manages feature flag evaluation with local caching and periodic polling."""

    POLL_INTERVAL = 30.0  # seconds

    def __init__(self, transport: "Transport"):
        self._transport = transport
        self._cache: dict[str, dict[str, Any]] = {}
        self._lock = threading.Lock()
        self._timer: threading.Timer | None = None
        self._running = False

    def start_polling(self) -> None:
        self._running = True
        self._poll()
        self._schedule_next_poll()

    def stop_polling(self) -> None:
        self._running = False
        if self._timer:
            self._timer.cancel()

    def evaluate_all(self, context: dict[str, Any] | None = None) -> dict[str, dict[str, Any]]:
        """Evaluate all flags for the given context (makes a fresh API call)."""
        try:
            params = {}
            if context:
                params["context"] = json.dumps(context)
            result = self._transport.get("/api/v1/flags/evaluate", params=params)
            with self._lock:
                self._cache = result.get("flags", {})
            return self._cache
        except Exception as e:
            print(f"[agentwatch] Failed to evaluate flags: {e}")
            return self._cache

    def is_flag_enabled(self, key: str, context: dict[str, Any] | None = None) -> bool:
        with self._lock:
            flag = self._cache.get(key)
        if flag is None:
            # Try fresh evaluation if not in cache
            self.evaluate_all(context)
            with self._lock:
                flag = self._cache.get(key)
        return flag.get("enabled", False) if flag else False

    def get_flag_payload(
        self, key: str, default: Any = None, context: dict[str, Any] | None = None
    ) -> Any:
        with self._lock:
            flag = self._cache.get(key)
        if flag is None:
            self.evaluate_all(context)
            with self._lock:
                flag = self._cache.get(key)
        if flag and flag.get("enabled"):
            return flag.get("payload", default)
        return default

    def _poll(self) -> None:
        try:
            result = self._transport.get("/api/v1/flags/evaluate")
            with self._lock:
                self._cache = result.get("flags", {})
        except Exception:
            pass  # Keep using cached values

    def _schedule_next_poll(self) -> None:
        if not self._running:
            return
        self._timer = threading.Timer(self.POLL_INTERVAL, self._on_poll)
        self._timer.daemon = True
        self._timer.start()

    def _on_poll(self) -> None:
        self._poll()
        self._schedule_next_poll()
