"""Pure deterministic Python Code Verifier and concession guardrails for PeerQuest."""

from typing import Any, Optional

from backend.schemas import VerifierResultSchema

MAX_ARRAY_LENGTH = 25
BINARY_SEARCH_STEP_BUDGET = 64
INSERTION_SORT_STEP_BUDGET = 400


def _format_output(value: Any) -> str:
    """Format verifier output values deterministically for display."""
    if isinstance(value, list):
        return "[" + ", ".join(str(item) for item in value) + "]"
    return str(value)


def _error_result(
    algorithm: str,
    arr: list[int],
    target: Optional[int],
    run_fixed_version: bool,
    step_budget: int,
    message: str,
) -> VerifierResultSchema:
    """Construct a structured invalid-input verifier result."""
    return VerifierResultSchema(
        algorithm=algorithm,
        valid_input=False,
        error=message,
        input_array=list(arr),
        target=target,
        run_fixed_version=run_fixed_version,
        actual_output=None,
        reference_output=None,
        actual_text="N/A",
        expected_text="N/A",
        passed_buggy_code=False,
        bug_confirmed=False,
        reference_valid=False,
        steps_executed=0,
        step_budget=step_budget,
        budget_exceeded=False,
        trace=[f"INPUT_REJECTED: {message}"],
    )


def run_binary_search(
    arr: list[int],
    target: int,
    inclusive: bool,
    step_budget: int = BINARY_SEARCH_STEP_BUDGET,
) -> tuple[int, list[str], int, bool]:
    """Execute binary search with either buggy (<) or reference (<=) loop condition."""
    left = 0
    right = len(arr) - 1
    trace: list[str] = []
    steps = 0

    while left <= right if inclusive else left < right:
        steps += 1
        if steps > step_budget:
            trace.append(f"BUDGET_EXCEEDED after {step_budget} steps at L={left}, R={right}")
            return -1, trace, steps, True

        mid = (left + right) // 2
        trace.append(f"step={steps}: L={left}, R={right}, mid={mid}, arr[mid]={arr[mid]}")
        if arr[mid] == target:
            trace.append(f"MATCH at index {mid} -> return {mid}")
            return mid, trace, steps, False
        if arr[mid] < target:
            left = mid + 1
        else:
            right = mid - 1

    trace.append(f"EXIT loop at L={left}, R={right} -> return -1")
    return -1, trace, steps, False


def run_insertion_sort(
    arr: list[int],
    include_zero: bool,
    step_budget: int = INSERTION_SORT_STEP_BUDGET,
) -> tuple[list[int], list[str], int, bool]:
    """Execute insertion sort with either buggy (j > 0) or reference (j >= 0) inner bound."""
    values = list(arr)
    trace: list[str] = []
    steps = 0

    for i in range(1, len(values)):
        key = values[i]
        j = i - 1
        shifts = 0

        while (j >= 0 if include_zero else j > 0) and values[j] > key:
            steps += 1
            if steps > step_budget:
                trace.append(f"BUDGET_EXCEEDED after {step_budget} steps at i={i}, j={j}")
                return values, trace, steps, True
            values[j + 1] = values[j]
            j -= 1
            shifts += 1

        values[j + 1] = key
        trace.append(
            f"i={i}: key={key}, shifts={shifts}, placed_at={j + 1} -> {_format_output(values)}"
        )

    if len(values) <= 1:
        trace.append(f"Single-element or trivial array -> {_format_output(values)}")

    return values, trace, steps, False


def run_binary_search_first_occurrence(
    arr: list[int],
    target: int,
    keep_searching_left: bool,
    step_budget: int = BINARY_SEARCH_STEP_BUDGET,
) -> tuple[int, list[str], int, bool]:
    """Execute first-occurrence binary search with buggy early-return or reference invariant."""
    left = 0
    right = len(arr) - 1
    ans = -1
    trace: list[str] = []
    steps = 0

    while left <= right:
        steps += 1
        if steps > step_budget:
            trace.append(f"BUDGET_EXCEEDED after {step_budget} steps at L={left}, R={right}")
            return -1, trace, steps, True

        mid = (left + right) // 2
        trace.append(
            f"step={steps}: L={left}, R={right}, mid={mid}, arr[mid]={arr[mid]}, ans={ans}"
        )
        if arr[mid] == target:
            if not keep_searching_left:
                trace.append(f"EARLY_RETURN at index {mid} -> return {mid}")
                return mid, trace, steps, False
            ans = mid
            right = mid - 1
        elif arr[mid] < target:
            left = mid + 1
        else:
            right = mid - 1

    trace.append(f"EXIT loop at L={left}, R={right} -> return ans={ans}")
    return ans, trace, steps, False


def _validate_reference_output(
    algorithm: str,
    arr: list[int],
    target: Optional[int],
    reference_output: Any,
) -> bool:
    """Independently check reference output invariants."""
    if algorithm == "binary_search":
        if reference_output == -1:
            return target not in arr
        return (
            isinstance(reference_output, int)
            and 0 <= reference_output < len(arr)
            and arr[reference_output] == target
        )
    if algorithm == "binary_search_first_occurrence":
        if reference_output == -1:
            return target not in arr
        return (
            isinstance(reference_output, int)
            and 0 <= reference_output < len(arr)
            and arr[reference_output] == target
            and target not in arr[:reference_output]
        )
    if algorithm == "insertion_sort":
        return reference_output == sorted(arr)
    return False


def verify_counterexample(
    algorithm: str,
    arr: list[int],
    target: Optional[int] = None,
    run_fixed_version: bool = False,
    step_budget: Optional[int] = None,
) -> VerifierResultSchema:
    """Run deterministic code verification against peer implementation and reference."""
    default_budget = (
        INSERTION_SORT_STEP_BUDGET
        if algorithm == "insertion_sort"
        else BINARY_SEARCH_STEP_BUDGET
    )
    effective_budget = default_budget if step_budget is None else max(1, step_budget)

    # Error results use strict types too, so never pass malformed data to them.
    if target is not None and (isinstance(target, bool) or not isinstance(target, int)):
        return _error_result(
            algorithm,
            [],
            None,
            run_fixed_version,
            effective_budget,
            "Target must be an integer when provided.",
        )

    if not arr:
        return _error_result(
            algorithm,
            [],
            target,
            run_fixed_version,
            effective_budget,
            "Input array must contain at least 1 integer.",
        )

    if any(isinstance(item, bool) or not isinstance(item, int) for item in arr):
        return _error_result(
            algorithm,
            [],
            target,
            run_fixed_version,
            effective_budget,
            "All array items must be plain integers.",
        )

    if len(arr) > MAX_ARRAY_LENGTH:
        return _error_result(
            algorithm,
            arr[:MAX_ARRAY_LENGTH],
            target,
            run_fixed_version,
            effective_budget,
            f"Keep test arrays at most {MAX_ARRAY_LENGTH} elements.",
        )

    if algorithm in ("binary_search", "binary_search_first_occurrence"):
        if target is None:
            return _error_result(
                algorithm,
                arr,
                None,
                run_fixed_version,
                effective_budget,
                "An integer target is required for binary search verification.",
            )
        if arr != sorted(arr):
            return _error_result(
                algorithm,
                arr,
                target,
                run_fixed_version,
                effective_budget,
                "Binary search requires a sorted array in ascending order (e.g. 1, 3, 5, 7).",
            )

    if algorithm == "binary_search":
        assert target is not None
        actual_output, trace, steps, budget_exceeded = run_binary_search(
            arr, target, inclusive=run_fixed_version, step_budget=effective_budget
        )
        reference_output, _, _, ref_exceeded = run_binary_search(
            arr, target, inclusive=True, step_budget=effective_budget
        )
    elif algorithm == "insertion_sort":
        actual_output, trace, steps, budget_exceeded = run_insertion_sort(
            arr, include_zero=run_fixed_version, step_budget=effective_budget
        )
        reference_output, _, _, ref_exceeded = run_insertion_sort(
            arr, include_zero=True, step_budget=effective_budget
        )
    elif algorithm == "binary_search_first_occurrence":
        assert target is not None
        actual_output, trace, steps, budget_exceeded = run_binary_search_first_occurrence(
            arr, target, keep_searching_left=run_fixed_version, step_budget=effective_budget
        )
        reference_output, _, _, ref_exceeded = run_binary_search_first_occurrence(
            arr, target, keep_searching_left=True, step_budget=effective_budget
        )
    else:
        return _error_result(
            algorithm,
            arr,
            target,
            run_fixed_version,
            effective_budget,
            f"Unsupported algorithm '{algorithm}'.",
        )

    any_budget_exceeded = budget_exceeded or ref_exceeded
    reference_valid = (
        not any_budget_exceeded
        and _validate_reference_output(algorithm, arr, target, reference_output)
    )
    # Ordinary binary search accepts any index that contains the target.
    if algorithm == "binary_search":
        outputs_match = reference_valid and _validate_reference_output(
            algorithm, arr, target, actual_output
        )
    else:
        outputs_match = reference_valid and actual_output == reference_output
    bug_confirmed = (
        (not run_fixed_version)
        and reference_valid
        and (not any_budget_exceeded)
        and (not outputs_match)
    )

    return VerifierResultSchema(
        algorithm=algorithm,
        valid_input=True,
        error="Step budget exceeded during verification." if any_budget_exceeded else None,
        input_array=list(arr),
        target=target,
        run_fixed_version=run_fixed_version,
        actual_output=actual_output,
        reference_output=reference_output,
        actual_text=_format_output(actual_output),
        expected_text=_format_output(reference_output),
        passed_buggy_code=outputs_match,
        bug_confirmed=bug_confirmed,
        reference_valid=reference_valid,
        steps_executed=steps,
        step_budget=effective_budget,
        budget_exceeded=any_budget_exceeded,
        trace=trace,
    )


def can_peer_concede(verifier_result: VerifierResultSchema) -> bool:
    """Enforce deterministic guardrail: Alex cannot concede unless a real bug failed."""
    return (
        verifier_result.valid_input
        and verifier_result.reference_valid
        and verifier_result.bug_confirmed
        and not verifier_result.budget_exceeded
    )
