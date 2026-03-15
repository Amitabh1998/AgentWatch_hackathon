import time
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from agentwatch.client import AgentWatch

# Pricing per 1K tokens (input, output) in cents
MODEL_PRICING: dict[str, tuple[float, float]] = {
    "gpt-4o": (0.25, 1.0),
    "gpt-4o-mini": (0.015, 0.06),
    "gpt-4-turbo": (1.0, 3.0),
    "gpt-4": (3.0, 6.0),
    "gpt-3.5-turbo": (0.05, 0.15),
}


def patch_openai(client: "AgentWatch") -> None:
    """Monkey-patch OpenAI's chat.completions.create to auto-capture events."""
    try:
        import openai
    except ImportError:
        return

    original_create = openai.chat.completions.create.__func__ if hasattr(openai.chat.completions.create, '__func__') else None

    # Get the Completions class
    completions_cls = type(openai.resources.chat.completions.Completions.create)

    _original = openai.resources.chat.completions.Completions.create

    def patched_create(self_inner: Any, *args: Any, **kwargs: Any) -> Any:
        start = time.time()
        try:
            result = _original(self_inner, *args, **kwargs)
            latency_ms = int((time.time() - start) * 1000)

            model = kwargs.get("model", getattr(result, "model", "unknown"))
            usage = getattr(result, "usage", None)
            prompt_tokens = getattr(usage, "prompt_tokens", 0) if usage else 0
            completion_tokens = getattr(usage, "completion_tokens", 0) if usage else 0

            # Calculate cost
            pricing = MODEL_PRICING.get(model, (0, 0))
            cost_cents = (prompt_tokens / 1000 * pricing[0]) + (completion_tokens / 1000 * pricing[1])

            # Find active session
            # Events are captured if there's a current session context
            # For now, store in a global buffer that sessions can pick up
            event_data = {
                "event_type": "llm_call",
                "name": f"openai.{model}",
                "model": model,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "cost_cents": round(cost_cents, 4),
                "latency_ms": latency_ms,
                "input": {"messages": kwargs.get("messages", [])},
                "output": {
                    "content": getattr(result.choices[0].message, "content", "") if result.choices else "",
                    "finish_reason": result.choices[0].finish_reason if result.choices else None,
                },
            }

            # Store for active sessions to pick up
            from agentwatch._context import get_active_session
            active = get_active_session()
            if active and active.id:
                active._client._event_buffer.add(active.id, event_data)

            return result
        except Exception:
            raise

    openai.resources.chat.completions.Completions.create = patched_create  # type: ignore
