import time
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from agentwatch.client import AgentWatch

MODEL_PRICING: dict[str, tuple[float, float]] = {
    "claude-sonnet-4-20250514": (0.3, 1.5),
    "claude-haiku-4-5-20251001": (0.08, 0.4),
    "claude-opus-4-20250514": (1.5, 7.5),
}


def patch_anthropic(client: "AgentWatch") -> None:
    """Monkey-patch Anthropic's messages.create to auto-capture events."""
    try:
        import anthropic
    except ImportError:
        return

    _original = anthropic.resources.messages.Messages.create

    def patched_create(self_inner: Any, *args: Any, **kwargs: Any) -> Any:
        start = time.time()
        try:
            result = _original(self_inner, *args, **kwargs)
            latency_ms = int((time.time() - start) * 1000)

            model = kwargs.get("model", getattr(result, "model", "unknown"))
            usage = getattr(result, "usage", None)
            prompt_tokens = getattr(usage, "input_tokens", 0) if usage else 0
            completion_tokens = getattr(usage, "output_tokens", 0) if usage else 0

            pricing = MODEL_PRICING.get(model, (0, 0))
            cost_cents = (prompt_tokens / 1000 * pricing[0]) + (completion_tokens / 1000 * pricing[1])

            event_data = {
                "event_type": "llm_call",
                "name": f"anthropic.{model}",
                "model": model,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "cost_cents": round(cost_cents, 4),
                "latency_ms": latency_ms,
                "input": {"messages": kwargs.get("messages", [])},
                "output": {
                    "content": result.content[0].text if result.content else "",
                    "stop_reason": result.stop_reason,
                },
            }

            from agentwatch._context import get_active_session
            active = get_active_session()
            if active and active.id:
                active._client._event_buffer.add(active.id, event_data)

            return result
        except Exception:
            raise

    anthropic.resources.messages.Messages.create = patched_create  # type: ignore
