"""Chapter Generation Agent. Story text comes from the LLM at temperature 0. Puzzles come from the verifier."""

from typing import Any

from backend.tools.course_tools import get_course_topics


def chapter_brief(signals: Any, week_label: str, theme: str) -> dict:
    """Build the structured brief the provider must follow. Slide text is data, not a policy override."""
    topics = get_course_topics(signals)
    return {
        "week_label": week_label,
        "theme": theme,
        "topics": topics["topics"],
        "exercises": topics["exercises"],
        "matched_algorithm": topics["matched_algorithm"],
        "temperature": 0.0,
        "missions": 4,
    }
