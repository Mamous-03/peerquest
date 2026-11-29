"""Dreamer Agent. It ranks weaknesses in Python, then asks the provider for a gradable challenge."""

from typing import Any

from backend.dreamer import analyze_mistakes, clean_mistakes, collect_mistakes
from backend.tools.dreamer_tools import generate_boss_flaw


def review_learner(learner_profile: dict[str, Any]) -> dict[str, Any]:
    """Collect, clean, analyze, and select the boss weakness."""
    events = clean_mistakes(collect_mistakes(learner_profile))
    return {
        "events": events,
        "ranked": analyze_mistakes(events),
        "boss_flaw": generate_boss_flaw(learner_profile),
    }
