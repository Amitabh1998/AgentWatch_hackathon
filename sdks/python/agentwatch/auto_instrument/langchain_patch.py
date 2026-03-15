import time
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from agentwatch.client import AgentWatch


def patch_langchain(client: "AgentWatch") -> None:
    """Monkey-patch LangChain's chain.invoke to auto-capture events."""
    try:
        from langchain_core.runnables import RunnableSequence
    except ImportError:
        return

    _original = RunnableSequence.invoke

    def patched_invoke(self_inner: Any, input: Any, config: Any = None, **kwargs: Any) -> Any:
        start = time.time()
        try:
            result = _original(self_inner, input, config, **kwargs)
            latency_ms = int((time.time() - start) * 1000)

            event_data = {
                "event_type": "tool_call",
                "name": f"langchain.{type(self_inner).__name__}",
                "tool_name": type(self_inner).__name__,
                "latency_ms": latency_ms,
                "tool_input": input if isinstance(input, dict) else {"input": str(input)},
                "tool_output": result if isinstance(result, dict) else {"output": str(result)},
                "tool_status": "success",
            }

            from agentwatch._context import get_active_session
            active = get_active_session()
            if active and active.id:
                active._client._event_buffer.add(active.id, event_data)

            return result
        except Exception as e:
            latency_ms = int((time.time() - start) * 1000)
            event_data = {
                "event_type": "error",
                "name": f"langchain.{type(self_inner).__name__}.error",
                "latency_ms": latency_ms,
                "metadata": {"error": str(e)},
            }
            from agentwatch._context import get_active_session
            active = get_active_session()
            if active and active.id:
                active._client._event_buffer.add(active.id, event_data)
            raise

    RunnableSequence.invoke = patched_invoke  # type: ignore
