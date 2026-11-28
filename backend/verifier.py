"""Pure deterministic Python Code Verifier and concession guardrails for PeerQuest."""

from typing import Any, Optional

from backend.schemas import (
    PatchBlockSchema,
    PatchConditionOptionSchema,
    PatchPuzzleSchema,
    PatchTestCaseResult,
    TracePuzzleSchema,
    TraceStepPromptSchema,
    TraceStepResultSchema,
    TraceStepSubmission,
    VerifierResultSchema,
)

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


def compute_binary_search_trace_steps(
    arr: list[int], target: int
) -> list[tuple[int, int, int, str]]:
    """Compute exact (left, right, mid, next_action) steps for reference binary search."""
    if not arr or arr != sorted(arr):
        raise ValueError("Trace array must be a non-empty sorted list of integers.")

    left = 0
    right = len(arr) - 1
    steps: list[tuple[int, int, int, str]] = []
    while left <= right and len(steps) < 12:
        mid = (left + right) // 2
        if arr[mid] == target:
            steps.append((left, right, mid, "found"))
            return steps
        if arr[mid] < target:
            action = "not_found" if left == right else "go_right"
            steps.append((left, right, mid, action))
            left = mid + 1
        else:
            action = "not_found" if left == right else "go_left"
            steps.append((left, right, mid, action))
            right = mid - 1
    return steps


def build_trace_puzzle(
    mission_id: str = "mission_1_trace",
    algorithm: str = "binary_search",
    arr: Optional[list[int]] = None,
    target: Optional[int] = None,
) -> TracePuzzleSchema:
    """Build deterministic Mission 1 (Trace Lock) puzzle without LLM calls."""
    if arr is None or target is None:
        if algorithm == "insertion_sort":
            puzzle_arr, puzzle_target = [-5, -2, 0, 4], 4
        else:
            puzzle_arr, puzzle_target = [1, 3, 5, 7], 7
    else:
        puzzle_arr, puzzle_target = list(arr), int(target)

    expected = compute_binary_search_trace_steps(puzzle_arr, puzzle_target)
    prompts = [
        TraceStepPromptSchema(
            step_number=idx,
            prompt=f"Trace step {idx}: enter left, right, mid, and next action.",
            hint="Compute mid = (left + right) // 2 and compare arr[mid] with target.",
        )
        for idx, _ in enumerate(expected, start=1)
    ]
    return TracePuzzleSchema(
        mission_id=mission_id,
        algorithm="binary_search",
        array=puzzle_arr,
        target=puzzle_target,
        code_lines=[
            "left, right = 0, len(arr) - 1",
            "while left <= right:",
            "    mid = (left + right) // 2",
            "    if arr[mid] == target: return mid",
            "    elif arr[mid] < target: left = mid + 1",
            "    else: right = mid - 1",
            "return -1",
        ],
        expected_step_count=len(expected),
        steps=prompts,
    )


def grade_trace_mission(
    arr: list[int],
    target: int,
    submitted_steps: list[TraceStepSubmission],
) -> tuple[bool, int, int, list[TraceStepResultSchema], list[str]]:
    """Deterministically grade every submitted pointer step in Mission 1 (Trace Lock)."""
    expected = compute_binary_search_trace_steps(arr, target)
    step_results: list[TraceStepResultSchema] = []
    mistakes: list[str] = []
    correct_count = 0

    for idx, (exp_l, exp_r, exp_m, exp_act) in enumerate(expected, start=1):
        if idx > len(submitted_steps):
            msg = (
                f"Step {idx} missing: expected L={exp_l}, R={exp_r}, mid={exp_m}, action={exp_act}."
            )
            step_results.append(
                TraceStepResultSchema(
                    step_number=idx,
                    correct=False,
                    expected_left=exp_l,
                    expected_right=exp_r,
                    expected_mid=exp_m,
                    expected_action=exp_act,
                    feedback=msg,
                )
            )
            mistakes.append(f"Mission 1 Trace Step {idx}: missed pointer check ({exp_act}).")
            continue

        sub = submitted_steps[idx - 1]
        ok = (
            sub.left == exp_l
            and sub.right == exp_r
            and sub.mid == exp_m
            and sub.next_action == exp_act
        )
        if ok:
            correct_count += 1
            feedback = f"Step {idx} exact: L={exp_l}, R={exp_r}, mid={exp_m} -> {exp_act}."
        else:
            feedback = (
                f"Step {idx} mismatch: got L={sub.left}, R={sub.right}, mid={sub.mid}, {sub.next_action}; "
                f"expected L={exp_l}, R={exp_r}, mid={exp_m}, {exp_act}."
            )
            mistakes.append(
                f"Mission 1 Trace Step {idx}: wrong pointer or branch (expected mid={exp_m}, {exp_act})."
            )
        step_results.append(
            TraceStepResultSchema(
                step_number=idx,
                correct=ok,
                expected_left=exp_l,
                expected_right=exp_r,
                expected_mid=exp_m,
                expected_action=exp_act,
                feedback=feedback,
            )
        )

    if len(submitted_steps) > len(expected):
        mistakes.append(
            f"Mission 1 Trace: submitted {len(submitted_steps)} steps, expected {len(expected)}."
        )

    passed = (len(submitted_steps) == len(expected)) and (correct_count == len(expected))
    return passed, correct_count, len(expected), step_results, mistakes


def _patch_spec(algorithm: str) -> dict[str, Any]:
    """Return canonical Mission 2 patch configuration for supported algorithms."""
    if algorithm == "insertion_sort":
        return {
            "algorithm": "insertion_sort",
            "prompt": "Order the insertion sort blocks and select the loop guard that reaches index 0.",
            "canonical_order": ["s_for", "s_key", "s_shift", "s_place"],
            "blocks": [
                PatchBlockSchema(block_id="s_shift", code="    arr[j + 1] = arr[j]; j -= 1"),
                PatchBlockSchema(block_id="s_for", code="for i in range(1, len(arr)):"),
                PatchBlockSchema(block_id="s_place", code="arr[j + 1] = key"),
                PatchBlockSchema(block_id="s_key", code="key = arr[i]; j = i - 1"),
            ],
            "correct_condition": "cond_ge0",
            "conditions": [
                PatchConditionOptionSchema(
                    condition_id="cond_gt0", code="while j > 0 and arr[j] > key:"
                ),
                PatchConditionOptionSchema(
                    condition_id="cond_ge0", code="while j >= 0 and arr[j] > key:"
                ),
                PatchConditionOptionSchema(
                    condition_id="cond_lt0", code="while j < 0 and arr[j] > key:"
                ),
            ],
            "tests": [
                ("Already sorted [1, 2, 3, 4]", [1, 2, 3, 4], None, [1, 2, 3, 4]),
                ("Move minimum to index 0 in [3, 1, 2]", [3, 1, 2], None, [1, 2, 3]),
                ("Shift repeated negatives [0, -3, -3]", [0, -3, -3], None, [-3, -3, 0]),
            ],
        }
    if algorithm == "binary_search_first_occurrence":
        return {
            "algorithm": "binary_search_first_occurrence",
            "prompt": "Order the binary search blocks and select the match action that finds the earliest copy.",
            "canonical_order": ["f_init", "f_loop", "f_save", "f_ret"],
            "blocks": [
                PatchBlockSchema(block_id="f_save", code="if arr[mid] == target: <MATCH_ACTION>"),
                PatchBlockSchema(block_id="f_init", code="left, right, ans = 0, len(arr) - 1, -1"),
                PatchBlockSchema(block_id="f_ret", code="return ans"),
                PatchBlockSchema(block_id="f_loop", code="while left <= right: mid = (left + right) // 2"),
            ],
            "correct_condition": "cond_left",
            "conditions": [
                PatchConditionOptionSchema(
                    condition_id="cond_early", code="return mid  # stop at first match"
                ),
                PatchConditionOptionSchema(
                    condition_id="cond_left", code="ans = mid; right = mid - 1  # search left"
                ),
                PatchConditionOptionSchema(
                    condition_id="cond_right", code="ans = mid; left = mid + 1  # search right"
                ),
            ],
            "tests": [
                ("Unique match [1, 2, 3, 4], target=2", [1, 2, 3, 4], 2, 1),
                ("Repeated copies [1, 2, 2, 2, 5], target=2", [1, 2, 2, 2, 5], 2, 1),
                ("Front duplicates [-7, -7, -7, -2], target=-7", [-7, -7, -7, -2], -7, 0),
            ],
        }
    return {
        "algorithm": "binary_search",
        "prompt": "Order the binary search blocks and pick the loop guard that checks single-element intervals.",
        "canonical_order": ["b_init", "b_mid", "b_cmp", "b_ret"],
        "blocks": [
            PatchBlockSchema(
                block_id="b_cmp",
                code="if arr[mid] == target: return mid\nelif arr[mid] < target: left = mid + 1\nelse: right = mid - 1",
            ),
            PatchBlockSchema(block_id="b_init", code="left, right = 0, len(arr) - 1"),
            PatchBlockSchema(block_id="b_ret", code="return -1"),
            PatchBlockSchema(block_id="b_mid", code="mid = (left + right) // 2"),
        ],
        "correct_condition": "cond_le",
        "conditions": [
            PatchConditionOptionSchema(condition_id="cond_lt", code="while left < right:"),
            PatchConditionOptionSchema(condition_id="cond_le", code="while left <= right:"),
            PatchConditionOptionSchema(condition_id="cond_ne", code="while left != right:"),
            PatchConditionOptionSchema(condition_id="cond_gt", code="while left > right:"),
        ],
        "tests": [
            ("Normal mid-right hit [2, 4, 6, 8], target=6", [2, 4, 6, 8], 6, 2),
            ("Single-element interval [5], target=5", [5], 5, 0),
            ("Last-element boundary [1, 3, 5, 7], target=7", [1, 3, 5, 7], 7, 3),
        ],
    }


def build_patch_puzzle(
    mission_id: str = "mission_2_patch",
    algorithm: str = "binary_search",
) -> PatchPuzzleSchema:
    """Build deterministic Mission 2 (Bridge Patch) puzzle with shuffled blocks."""
    spec = _patch_spec(algorithm)
    return PatchPuzzleSchema(
        mission_id=mission_id,
        algorithm=spec["algorithm"],
        prompt=spec["prompt"],
        blocks=spec["blocks"],
        condition_options=spec["conditions"],
        test_case_descriptions=[item[0] for item in spec["tests"]],
    )


def _run_patch_condition(
    algorithm: str, condition_id: str, arr: list[int], target: Optional[int]
) -> Any:
    """Run one selected Mission 2 loop guard deterministically against real inputs."""
    if algorithm == "insertion_sort":
        if condition_id == "cond_ge0":
            out, _, _, _ = run_insertion_sort(arr, include_zero=True)
            return out
        if condition_id == "cond_gt0":
            out, _, _, _ = run_insertion_sort(arr, include_zero=False)
            return out
        return list(arr)

    if algorithm == "binary_search_first_occurrence":
        assert target is not None
        if condition_id == "cond_left":
            out, _, _, _ = run_binary_search_first_occurrence(arr, target, keep_searching_left=True)
            return out
        if condition_id == "cond_early":
            out, _, _, _ = run_binary_search_first_occurrence(arr, target, keep_searching_left=False)
            return out
        left, right, ans = 0, len(arr) - 1, -1
        while left <= right:
            mid = (left + right) // 2
            if arr[mid] == target:
                ans = mid
                left = mid + 1
            elif arr[mid] < target:
                left = mid + 1
            else:
                right = mid - 1
        return ans

    assert target is not None
    if condition_id == "cond_le":
        out, _, _, _ = run_binary_search(arr, target, inclusive=True)
        return out
    if condition_id == "cond_lt":
        out, _, _, _ = run_binary_search(arr, target, inclusive=False)
        return out
    if condition_id == "cond_ne":
        left, right = 0, len(arr) - 1
        steps = 0
        while left != right and steps < BINARY_SEARCH_STEP_BUDGET:
            steps += 1
            mid = (left + right) // 2
            if arr[mid] == target:
                return mid
            if arr[mid] < target:
                left = mid + 1
            else:
                right = mid - 1
        return -1
    return -1


def grade_patch_mission(
    ordered_block_ids: list[str],
    selected_condition_id: str,
    algorithm: str = "binary_search",
) -> tuple[bool, bool, bool, list[PatchTestCaseResult], list[str]]:
    """Deterministically grade Mission 2 (Bridge Patch) block order and Python test runs."""
    spec = _patch_spec(algorithm)
    order_correct = list(ordered_block_ids) == list(spec["canonical_order"])
    valid_conditions = {opt.condition_id for opt in spec["conditions"]}
    condition_correct = selected_condition_id == spec["correct_condition"]

    test_results: list[PatchTestCaseResult] = []
    mistakes: list[str] = []

    if not order_correct:
        mistakes.append("Mission 2 Patch: code blocks are in the wrong execution order.")

    if selected_condition_id not in valid_conditions:
        mistakes.append(f"Mission 2 Patch: unknown condition '{selected_condition_id}'.")
        for label, _, _, expected in spec["tests"]:
            test_results.append(
                PatchTestCaseResult(
                    label=label,
                    passed=False,
                    actual_text="INVALID",
                    expected_text=_format_output(expected),
                )
            )
        return False, order_correct, False, test_results, mistakes

    all_tests_passed = True
    for label, arr, target, expected in spec["tests"]:
        actual = _run_patch_condition(spec["algorithm"], selected_condition_id, arr, target)
        case_passed = order_correct and (actual == expected)
        if not case_passed:
            all_tests_passed = False
        test_results.append(
            PatchTestCaseResult(
                label=label,
                passed=case_passed,
                actual_text=_format_output(actual),
                expected_text=_format_output(expected),
            )
        )

    if not condition_correct:
        mistakes.append(
            f"Mission 2 Patch: selected loop guard '{selected_condition_id}' failed edge-case tests."
        )

    passed = order_correct and condition_correct and all_tests_passed
    return passed, order_correct, condition_correct, test_results, mistakes
