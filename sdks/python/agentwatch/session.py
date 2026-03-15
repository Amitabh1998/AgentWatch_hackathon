import time
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from agentwatch.client import AgentWatch


class Session:
    """Manages an agent session lifecycle."""

    def __init__(
        self,
        client: "AgentWatch",
        agent_id: str = "default",
        agent_type: str | None = None,
        framework: str | None = None,
        model: str | None = None,
        input_summary: str | None = None,
        metadata: dict[str, Any] | None = None,
        parent_session_id: str | None = None,
        freeze_flags: bool = False,
    ):
        self._client = client
        self._agent_id = agent_id
        self._agent_type = agent_type
        self._framework = framework
        self._model = model
        self._input_summary = input_summary
        self._metadata = metadata or {}
        self._parent_session_id = parent_session_id
        self._freeze_flags = freeze_flags
        self._step_number = 0
        self.id: str | None = None
        self.frozen_flags: dict[str, Any] = {}

    def start(self) -> "Session":
        """Start the session by creating it on the server."""
        result = self._client._transport.post(
            "/api/v1/sessions",
            {
                "agent_id": self._agent_id,
                "agent_type": self._agent_type,
                "framework": self._framework,
                "model": self._model,
                "input_summary": self._input_summary,
                "metadata": self._metadata,
                "parent_session_id": self._parent_session_id,
            },
        )
        self.id = result["id"]

        # Set this session as the active session in context
        from agentwatch._context import set_active_session
        set_active_session(self)

        # Freeze flags at session start
        if self._freeze_flags and self._client._flag_manager:
            context = {
                "agent_id": self._agent_id,
                "agent_type": self._agent_type or "",
                "session_id": self.id,
            }
            self.frozen_flags = self._client._flag_manager.evaluate_all(context)
            # Store frozen flags on server
            self._client._transport.patch(
                f"/api/v1/sessions/{self.id}",
                {"frozen_flags": self.frozen_flags},
            )

        return self

    def capture(
        self,
        event_type: str,
        data: dict[str, Any] | None = None,
        context: dict[str, Any] | None = None,
    ) -> None:
        """Capture an event within this session."""
        if not self.id:
            raise RuntimeError("Session not started. Call start() or use as context manager.")

        self._step_number += 1
        data = data or {}

        # Process context diffing
        context_fields = self._client._context_differ.process(context)

        # Apply PII scrubbing
        if self._client._scrub_pii:
            from agentwatch.pii_scrubber import scrub_pii
            data = scrub_pii(data, self._client._pii_patterns)

        event = {
            "event_type": event_type,
            "step_number": self._step_number,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()),
            **data,
            **context_fields,
        }

        if self.frozen_flags:
            event["active_flags"] = self.frozen_flags

        self._client._event_buffer.add(self.id, event)

    def is_flag_enabled(self, key: str) -> bool:
        """Check if a flag is enabled (uses frozen value if flags are frozen)."""
        if self.frozen_flags:
            flag = self.frozen_flags.get(key, {})
            return flag.get("enabled", False) if isinstance(flag, dict) else False
        if self._client._flag_manager:
            return self._client._flag_manager.is_flag_enabled(key)
        return False

    def get_flag(self, key: str, default: Any = None) -> Any:
        """Get a flag payload (uses frozen value if flags are frozen)."""
        if self.frozen_flags:
            flag = self.frozen_flags.get(key, {})
            if isinstance(flag, dict) and flag.get("enabled"):
                return flag.get("payload", default)
            return default
        if self._client._flag_manager:
            return self._client._flag_manager.get_flag_payload(key, default)
        return default

    def set_outcome(self, resolved: bool = True, cost_cents: int = 0) -> None:
        """Set the session outcome."""
        if not self.id:
            return
        self._client._transport.patch(
            f"/api/v1/sessions/{self.id}",
            {
                "status": "completed" if resolved else "error",
                "total_cost_cents": cost_cents,
                "total_steps": self._step_number,
            },
        )

    def end(self, status: str = "completed") -> None:
        """End the session."""
        from agentwatch._context import set_active_session
        set_active_session(None)

        if not self.id:
            return
        self._client._event_buffer.flush_all()
        self._client._transport.patch(
            f"/api/v1/sessions/{self.id}",
            {
                "status": status,
                "ended_at": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()),
                "total_steps": self._step_number,
            },
        )

    def __enter__(self) -> "Session":
        self.start()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        status = "error" if exc_type else "completed"
        self.end(status=status)
