"""Mission service. Routes ask this module before they persist a door result."""

from typing import Any

from backend.state_machine import MissionSequenceError, require_unlocked

CANONICAL = {
    "trace": "mission_1_trace",
    "patch": "mission_2_patch",
    "teach": "mission_3_teach_alex",
}


def guard_door(learner_profile: dict[str, Any], door: str) -> None:
    """Raise MissionSequenceError when the requested door is locked."""
    require_unlocked(learner_profile, CANONICAL[door])


__all__ = ["MissionSequenceError", "guard_door"]
