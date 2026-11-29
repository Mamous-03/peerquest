"""Deterministic chapter progression. Only a passing verifier result opens the next door."""

from typing import Any

from backend.config import MISSION_ORDER, NEXT_MISSION


class MissionSequenceError(Exception):
    """Raised when a learner tries to play a door that is still locked."""


def clamp_monster_distance(value: int) -> int:
    """Keep monster distance within [10, 100] unless the vault is fully escaped."""
    return max(10, min(100, int(value)))


def ensure_mission_fields(learner_profile: dict[str, Any]) -> None:
    """Backfill 4-mission progress fields on persisted learner profiles."""
    learner_profile.setdefault("monster_distance", 65)
    if not learner_profile.get("unlocked_missions"):
        learner_profile["unlocked_missions"] = ["mission_1_trace"]
    learner_profile.setdefault("completed_missions", [])
    learner_profile.setdefault("mission_mistakes", [])
    learner_profile.setdefault("escaped_vault", False)
    learner_profile.setdefault("boss_chapter_id", None)


def require_unlocked(learner_profile: dict[str, Any], mission_id: str) -> None:
    """Reject a mission that the state machine has not opened yet."""
    ensure_mission_fields(learner_profile)
    if mission_id not in MISSION_ORDER:
        raise MissionSequenceError(f"Unknown mission '{mission_id}'.")
    unlocked = list(learner_profile.get("unlocked_missions") or [])
    if mission_id not in unlocked:
        raise MissionSequenceError(
            f"{mission_id} is locked. Finish the previous door before opening this one."
        )


def record_mission_mistake(
    learner_profile: dict[str, Any], message: str, distance_delta: int
) -> None:
    """Append one misconception and move the monster. Duplicate notes are ignored."""
    ensure_mission_fields(learner_profile)
    mistakes = list(learner_profile.get("mission_mistakes") or [])
    clean = message.strip()[:220]
    if clean and clean not in mistakes:
        mistakes.append(clean)
    learner_profile["mission_mistakes"] = mistakes[-20:]
    learner_profile["monster_distance"] = clamp_monster_distance(
        int(learner_profile.get("monster_distance", 65)) + distance_delta
    )


def mark_mission_unlocked(learner_profile: dict[str, Any], mission_id: str) -> None:
    """Unlock one mission id. Repeating the call does not duplicate it."""
    ensure_mission_fields(learner_profile)
    unlocked = list(learner_profile["unlocked_missions"])
    if mission_id not in unlocked:
        unlocked.append(mission_id)
    learner_profile["unlocked_missions"] = unlocked


def mark_mission_completed(learner_profile: dict[str, Any], mission_id: str) -> None:
    """Mark one mission completed and keep it unlocked. Repeats stay idempotent."""
    mark_mission_unlocked(learner_profile, mission_id)
    completed = list(learner_profile["completed_missions"])
    if mission_id not in completed:
        completed.append(mission_id)
    learner_profile["completed_missions"] = completed


def next_mission_id(mission_id: str) -> str | None:
    """Return the door that opens after this mission, if any."""
    return NEXT_MISSION.get(mission_id)


def apply_pass(learner_profile: dict[str, Any], mission_id: str, distance_gain: int = 15) -> str | None:
    """Record a successful door and return the next mission id."""
    mark_mission_completed(learner_profile, mission_id)
    nxt = next_mission_id(mission_id)
    if nxt:
        mark_mission_unlocked(learner_profile, nxt)
    if mission_id != "mission_4_dreamer_boss":
        learner_profile["monster_distance"] = clamp_monster_distance(
            int(learner_profile.get("monster_distance", 65)) + distance_gain
        )
    return nxt
