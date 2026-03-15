"""Base class for safety detectors."""

from dataclasses import dataclass, field
from typing import Any


@dataclass
class SafetyFlag:
    """A detected safety issue."""
    detector: str
    severity: str  # 'critical', 'high', 'medium', 'low'
    title: str
    description: str
    event_id: str | None = None
    evidence: dict[str, Any] = field(default_factory=dict)


class SafetyDetector:
    """Base class for all safety detectors."""

    name: str = "base"

    def analyze(self, events: list[dict[str, Any]]) -> list[SafetyFlag]:
        """Analyze a session's events and return any safety flags.

        Args:
            events: List of event dicts from the database, ordered by step_number.

        Returns:
            List of SafetyFlag objects for detected issues.
        """
        raise NotImplementedError
