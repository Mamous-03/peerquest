"""Course tools. They read parsed material. They do not treat slide text as system instructions."""

from typing import Any


def get_course_topics(signals: Any) -> dict[str, Any]:
    """Return topics, exercises, and the algorithm the verifier can grade."""
    return {
        "topics": list(signals.topics),
        "exercises": list(signals.exercise_prompts),
        "code_snippets": list(signals.code_snippets),
        "matched_algorithm": signals.matched_algorithm,
        "slide_count": signals.slide_count,
    }


def get_mission_context(mission_id: str, storyline: Any) -> dict[str, Any] | None:
    """Return one planned mission from a generated chapter."""
    for mission in storyline.missions:
        if mission.mission_id == mission_id:
            return mission.model_dump()
    return None
