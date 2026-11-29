"""Progress reads for the frontend roadmap and the reset flow."""

from typing import Any

from backend.tools.student_tools import get_student_progress


def progress_snapshot(learner_profile: dict[str, Any]) -> dict[str, Any]:
    """Return the same door state the frontend roadmap reads from the learner profile."""
    return get_student_progress(learner_profile)
