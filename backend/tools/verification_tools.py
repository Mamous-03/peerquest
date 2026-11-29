"""Verifier tools. Technical correctness always comes from these functions, never from Alex."""

from typing import Any, Optional

from backend.verifier import grade_patch_mission, grade_teach_mission, grade_trace_mission


def verify_trace(
    array: list[int],
    target: Optional[int],
    steps: list[Any],
    algorithm: str = "binary_search",
):
    """Validate a Mission 1 pointer trace."""
    return grade_trace_mission(array, target, steps, algorithm=algorithm)


def verify_code_patch(
    ordered_block_ids: list[str],
    selected_condition_id: str,
    algorithm: str = "binary_search",
):
    """Validate a Mission 2 block arrangement against the three fixed tests."""
    return grade_patch_mission(ordered_block_ids, selected_condition_id, algorithm=algorithm)


def verify_counterexample(algorithm: str, selected_option_id: str, explanation: str):
    """Check a Mission 3 concept choice. The explanation is scored by the rubric, not by free code execution."""
    return grade_teach_mission(algorithm, selected_option_id, explanation)
