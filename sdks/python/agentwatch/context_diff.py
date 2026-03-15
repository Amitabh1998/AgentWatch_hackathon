import hashlib
import json
from typing import Any

import jsonpatch


class ContextDiffer:
    """Handles context diffing using jsonpatch (RFC 6902).

    First event in a session gets a full context snapshot + SHA-256 hash.
    Subsequent events get only the diff from the previous event's context.
    If the diff is larger than 50% of a full snapshot, a new snapshot is sent instead.
    """

    def __init__(self):
        self._last_context: dict[str, Any] | None = None
        self._snapshot_sent = False

    def process(self, context: dict[str, Any] | None) -> dict[str, Any]:
        """Process context and return snapshot/diff payload fields.

        Returns a dict with either:
        - context_snapshot_hash + context_snapshot (first event or large diff)
        - context_diff (subsequent events with small diff)
        - empty dict (no context provided)
        """
        if context is None:
            return {}

        context_json = json.dumps(context, sort_keys=True)
        context_hash = hashlib.sha256(context_json.encode("utf-8")).hexdigest()

        # First event or no previous context: send full snapshot
        if self._last_context is None or not self._snapshot_sent:
            self._last_context = context
            self._snapshot_sent = True
            return {
                "context_snapshot_hash": context_hash,
                "context_snapshot": context,
            }

        # Compute diff
        patch = jsonpatch.make_patch(self._last_context, context)
        diff_list = patch.patch

        if not diff_list:
            # No changes
            self._last_context = context
            return {}

        # Check if diff is smaller than 50% of full snapshot
        diff_size = len(json.dumps(diff_list))
        snapshot_size = len(context_json)

        if diff_size > snapshot_size * 0.5:
            # Diff too large, send new snapshot
            self._last_context = context
            return {
                "context_snapshot_hash": context_hash,
                "context_snapshot": context,
            }

        self._last_context = context
        return {"context_diff": diff_list}

    def reset(self):
        """Reset state for a new session."""
        self._last_context = None
        self._snapshot_sent = False
