import atexit
from typing import Any

from agentwatch.transport import Transport
from agentwatch.events import EventBuffer
from agentwatch.context_diff import ContextDiffer
from agentwatch.flags import FlagManager
from agentwatch.session import Session


class AgentWatch:
    """Main AgentWatch SDK client.

    Usage:
        aw = AgentWatch(publishable_key="aw_pub_xxx", api_url="http://localhost:4000")

        # Context manager session
        with aw.session(agent_type="support_agent") as session:
            session.capture("llm_call", {"model": "gpt-4o", "tokens": 1500})
            session.set_outcome(resolved=True)

        # Manual event capture
        aw.capture("custom_event", {"key": "value"}, session_id="...")
    """

    def __init__(
        self,
        publishable_key: str,
        api_url: str = "http://localhost:4000",
        auto_instrument: bool = False,
        scrub_pii: bool = False,
        pii_patterns: list[str] | None = None,
    ):
        self._publishable_key = publishable_key
        self._api_url = api_url
        self._transport = Transport(api_url, publishable_key)
        self._event_buffer = EventBuffer(self._transport)
        self._context_differ = ContextDiffer()
        self._scrub_pii = scrub_pii
        self._pii_patterns = pii_patterns
        self._flag_manager: FlagManager | None = None

        # Initialize flag manager
        self._flag_manager = FlagManager(self._transport)
        self._flag_manager.start_polling()

        # Auto-instrumentation
        if auto_instrument:
            self._setup_auto_instrument()

        # Ensure flush on exit
        atexit.register(self.shutdown)

    def session(
        self,
        agent_id: str = "default",
        agent_type: str | None = None,
        framework: str | None = None,
        model: str | None = None,
        input_summary: str | None = None,
        metadata: dict[str, Any] | None = None,
        parent_session_id: str | None = None,
        freeze_flags: bool = False,
    ) -> Session:
        """Create a new session (use as context manager)."""
        self._context_differ.reset()
        return Session(
            client=self,
            agent_id=agent_id,
            agent_type=agent_type,
            framework=framework,
            model=model,
            input_summary=input_summary,
            metadata=metadata,
            parent_session_id=parent_session_id,
            freeze_flags=freeze_flags,
        )

    def capture(self, event_type: str, data: dict[str, Any] | None = None, session_id: str | None = None) -> None:
        """Capture a standalone event."""
        if not session_id:
            raise ValueError("session_id is required for standalone events")
        event = {"event_type": event_type, **(data or {})}
        self._event_buffer.add(session_id, event)

    def is_flag_enabled(self, key: str, context: dict[str, Any] | None = None) -> bool:
        """Evaluate a feature flag (live value, not frozen)."""
        if self._flag_manager:
            return self._flag_manager.is_flag_enabled(key, context)
        return False

    def get_flag_payload(self, key: str, default: Any = None, context: dict[str, Any] | None = None) -> Any:
        """Get a feature flag payload (live value, not frozen)."""
        if self._flag_manager:
            return self._flag_manager.get_flag_payload(key, default, context)
        return default

    def _setup_auto_instrument(self) -> None:
        """Set up auto-instrumentation for supported libraries."""
        from agentwatch.auto_instrument import instrument_all
        instrument_all(self)

    def shutdown(self) -> None:
        """Flush remaining events and clean up."""
        self._event_buffer.shutdown()
        if self._flag_manager:
            self._flag_manager.stop_polling()
        self._transport.close()
