"""Dreamer tool. The weakness ranking is deterministic. Challenge text still comes from the provider."""

from typing import Any

from backend.dreamer import top_weakness


def generate_boss_flaw(learner_profile: dict[str, Any]) -> dict[str, Any] | None:
    """Return the highest-priority weakness Dreamer should turn into Door 4."""
    return top_weakness(learner_profile)
