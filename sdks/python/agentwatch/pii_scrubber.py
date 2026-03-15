import re
from typing import Any

# PII detection patterns
PII_PATTERNS = {
    "email": re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}"),
    "phone": re.compile(r"\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b"),
    "ssn": re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),
    "credit_card": re.compile(r"\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b"),
    "ip_address": re.compile(r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b"),
}


def scrub_pii(data: Any, patterns: list[str] | None = None) -> Any:
    """Recursively scrub PII from data structure.

    Args:
        data: The data to scrub (dict, list, str, or primitive).
        patterns: List of pattern names to apply. Defaults to all patterns.

    Returns:
        Scrubbed data with PII replaced by [REDACTED_*] tokens.
    """
    active_patterns = patterns or list(PII_PATTERNS.keys())

    if isinstance(data, str):
        result = data
        for name in active_patterns:
            pattern = PII_PATTERNS.get(name)
            if pattern:
                result = pattern.sub(f"[REDACTED_{name.upper()}]", result)
        return result
    elif isinstance(data, dict):
        return {k: scrub_pii(v, patterns) for k, v in data.items()}
    elif isinstance(data, list):
        return [scrub_pii(item, patterns) for item in data]
    return data
