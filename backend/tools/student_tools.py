"""Student-state tools. Writes go through the state machine."""

from typing import Any

from backend.dreamer import top_weakness
from backend.state_machine import ensure_mission_fields, record_mission_mistake


def get_student_mistakes(learner_profile: dict[str, Any]) -> list[str]:
    """Return the misconception notes stored for this learner."""
    ensure_mission_fields(learner_profile)
    return list(learner_profile.get("mission_mistakes") or [])


def get_student_progress(learner_profile: dict[str, Any]) -> dict[str, Any]:
    """Return door completion and monster distance."""
    ensure_mission_fields(learner_profile)
    return {
        "unlocked_missions": list(learner_profile["unlocked_missions"]),
        "completed_missions": list(learner_profile["completed_missions"]),
        "monster_distance": int(learner_profile["monster_distance"]),
        "escaped_vault": bool(learner_profile.get("escaped_vault")),
        "top_weakness": top_weakness(learner_profile),
    }


def record_mistake(learner_profile: dict[str, Any], message: str, distance_delta: int = -10) -> None:
    """Store one misconception. Duplicate text is ignored."""
    record_mission_mistake(learner_profile, message, distance_delta)


def reset_demo_progress(learner_profile: dict[str, Any]) -> dict[str, Any]:
    """Clear mission progress on a demo profile. Chapter content is left in place."""
    learner_profile["monster_distance"] = 65
    learner_profile["unlocked_missions"] = ["mission_1_trace"]
    learner_profile["completed_missions"] = []
    learner_profile["mission_mistakes"] = []
    learner_profile["escaped_vault"] = False
    learner_profile["boss_chapter_id"] = None
    return learner_profile
