from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from agentwatch.client import AgentWatch


def instrument_all(client: "AgentWatch") -> None:
    """Auto-instrument all supported libraries."""
    _try_instrument_openai(client)
    _try_instrument_anthropic(client)
    _try_instrument_langchain(client)


def _try_instrument_openai(client: "AgentWatch") -> None:
    try:
        from agentwatch.auto_instrument.openai_patch import patch_openai
        patch_openai(client)
    except ImportError:
        pass


def _try_instrument_anthropic(client: "AgentWatch") -> None:
    try:
        from agentwatch.auto_instrument.anthropic_patch import patch_anthropic
        patch_anthropic(client)
    except ImportError:
        pass


def _try_instrument_langchain(client: "AgentWatch") -> None:
    try:
        from agentwatch.auto_instrument.langchain_patch import patch_langchain
        patch_langchain(client)
    except ImportError:
        pass
