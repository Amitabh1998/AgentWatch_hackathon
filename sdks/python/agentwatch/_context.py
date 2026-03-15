"""Thread-safe active session tracking using contextvars."""
from contextvars import ContextVar
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from agentwatch.session import Session

_active_session: ContextVar["Session | None"] = ContextVar("_active_session", default=None)


def get_active_session() -> "Session | None":
    return _active_session.get()


def set_active_session(session: "Session | None") -> None:
    _active_session.set(session)
