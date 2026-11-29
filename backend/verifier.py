"""Pure deterministic Python Code Verifier and concession guardrails for PeerQuest."""

from typing import Any, Optional

from backend.schemas import (
    PatchBlockSchema,
    PatchConditionOptionSchema,
    PatchPuzzleSchema,
    PatchTestCaseResult,
    TeachOptionSchema,
    TeachPuzzleSchema,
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


def run_bst_locate(
    arr: list[int],
    target: int,
    inclusive_left: bool = True,
    step_budget: int = BINARY_SEARCH_STEP_BUDGET,
) -> tuple[int, list[str], int, bool]:
    """Execute external BST locate(k) over sorted keys with buggy (>) or reference (>=) rule."""
    left = 0
    right = len(arr) - 1
    trace: list[str] = []
    steps = 0

    while left < right:
        steps += 1
        if steps > step_budget:
            trace.append(f"BUDGET_EXCEEDED after {step_budget} steps at L={left}, R={right}")
            return -1, trace, steps, True

        mid = (left + right) // 2
        splitter_key = arr[mid]
        trace.append(
            f"step={steps}: range=[{left}..{right}], splitter={splitter_key}, target={target}"
        )
        go_left = splitter_key >= target if inclusive_left else splitter_key > target
        if go_left:
            trace.append(
                f"key({splitter_key}) {'>=' if inclusive_left else '>'} {target} -> left subtree"
            )
            right = mid
        else:
            trace.append(f"go right subtree (left={mid + 1})")
            left = mid + 1

    leaf = arr[left]
    result = leaf if leaf >= target else -1
    trace.append(
        f"LEAF index={left}, key={leaf} -> locate({target})={result if result != -1 else 'infinity (-1)'}"
    )
    return result, trace, steps, False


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
    if algorithm == "bst_locate":
        assert target is not None
        expected_candidates = [val for val in arr if val >= target]
        expected = expected_candidates[0] if expected_candidates else -1
        return reference_output == expected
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

    if algorithm in ("binary_search", "binary_search_first_occurrence", "bst_locate"):
        if target is None:
            return _error_result(
                algorithm,
                arr,
                None,
                run_fixed_version,
                effective_budget,
                "An integer target is required for search verification.",
            )
        if arr != sorted(arr):
            return _error_result(
                algorithm,
                arr,
                target,
                run_fixed_version,
                effective_budget,
                "Search verification requires a sorted array in ascending order (e.g. 1, 3, 5, 7).",
            )
        if algorithm == "bst_locate" and len(set(arr)) != len(arr):
            return _error_result(
                algorithm,
                arr,
                target,
                run_fixed_version,
                effective_budget,
                "BST locate requires unique leaf keys in ascending order (e.g. 3, 5, 10, 14, 19, 28).",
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
    elif algorithm == "bst_locate":
        assert target is not None
        actual_output, trace, steps, budget_exceeded = run_bst_locate(
            arr, target, inclusive_left=run_fixed_version, step_budget=effective_budget
        )
        reference_output, _, _, ref_exceeded = run_bst_locate(
            arr, target, inclusive_left=True, step_budget=effective_budget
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


def compute_bst_locate_trace_steps(
    arr: list[int], target: int
) -> list[tuple[int, int, int, str]]:
    """Compute exact external BST locate(k) steps across internal splitters and leaf target."""
    if not arr or arr != sorted(arr) or len(set(arr)) != len(arr):
        raise ValueError("BST locate requires unique leaf keys in ascending order.")

    left = 0
    right = len(arr) - 1
    steps: list[tuple[int, int, int, str]] = []
    while left < right and len(steps) < 11:
        mid = (left + right) // 2
        if arr[mid] >= target:
            steps.append((left, right, mid, "go_left"))
            right = mid
        else:
            steps.append((left, right, mid, "go_right"))
            left = mid + 1

    action = "found" if arr[left] >= target else "not_found"
    steps.append((left, right, left, action))
    return steps


def build_trace_puzzle(
    mission_id: str = "mission_1_trace",
    algorithm: str = "binary_search",
    arr: Optional[list[int]] = None,
    target: Optional[int] = None,
) -> TracePuzzleSchema:
    """Build deterministic Mission 1 (Trace Lock) puzzle without LLM calls."""
    if algorithm == "bst_locate":
        puzzle_arr = list(arr) if arr is not None else [3, 5, 10, 14, 19, 28]
        puzzle_target = int(target) if target is not None else 10
        expected = compute_bst_locate_trace_steps(puzzle_arr, puzzle_target)
        prompts = [
            TraceStepPromptSchema(
                step_number=idx,
                prompt=f"Trace BST step {idx}: enter left, right, mid, and subtree action.",
                hint="Check splitter key arr[mid]: if key >= target go_left (right = mid), else go_right; at leaf check arr[mid] >= target.",
            )
            for idx, _ in enumerate(expected, start=1)
        ]
        return TracePuzzleSchema(
            mission_id=mission_id,
            algorithm="bst_locate",
            array=puzzle_arr,
            target=puzzle_target,
            code_lines=[
                "left, right = 0, len(arr) - 1",
                "while left < right:",
                "    mid = (left + right) // 2",
                "    if arr[mid] >= target:",
                "        right = mid  # left subtree holds keys <= arr[mid]",
                "    else: left = mid + 1",
                "return arr[left] if arr[left] >= target else -1",
            ],
            expected_step_count=len(expected),
            steps=prompts,
        )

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
    algorithm: str = "binary_search",
) -> tuple[bool, int, int, list[TraceStepResultSchema], list[str]]:
    """Deterministically grade every submitted pointer step in Mission 1 (Trace Lock)."""
    expected = (
        compute_bst_locate_trace_steps(arr, target)
        if algorithm == "bst_locate"
        else compute_binary_search_trace_steps(arr, target)
    )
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
            if not mistakes:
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
                f"Mission 1 trace, step {idx}: you used bounds {sub.left}–{sub.right} and chose {sub.next_action.replace('_', ' ')}. "
                f"The range was {exp_l}–{exp_r}; at midpoint {exp_m}, the next action was {exp_act.replace('_', ' ')}."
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
    if algorithm == "bst_locate":
        return {
            "algorithm": "bst_locate",
            "prompt": "Order the external BST locate(k) blocks and select the subtree branch rule (k1 <= k < k2).",
            "canonical_order": ["t_init", "t_loop", "t_branch", "t_ret"],
            "blocks": [
                PatchBlockSchema(
                    block_id="t_branch",
                    code="<BRANCH_GUARD>: right = mid\nelse: left = mid + 1",
                ),
                PatchBlockSchema(
                    block_id="t_init",
                    code="left, right = 0, len(arr) - 1",
                ),
                PatchBlockSchema(
                    block_id="t_ret",
                    code="return arr[left] if arr[left] >= target else -1",
                ),
                PatchBlockSchema(
                    block_id="t_loop",
                    code="while left < right: mid = (left + right) // 2",
                ),
            ],
            "correct_condition": "cond_ge",
            "conditions": [
                PatchConditionOptionSchema(
                    condition_id="cond_gt", code="if key > target:"
                ),
                PatchConditionOptionSchema(
                    condition_id="cond_ge", code="if key >= target:"
                ),
                PatchConditionOptionSchema(
                    condition_id="cond_eq", code="if key == target:"
                ),
            ],
            "tests": [
                ("Locate between leaves [3, 5, 10, 14, 19, 28], target=9", [3, 5, 10, 14, 19, 28], 9, 10),
                ("Exact splitter key [3, 5, 10, 14, 19, 28], target=10", [3, 5, 10, 14, 19, 28], 10, 10),
                ("Leftmost leaf [3, 5, 10, 14, 19, 28], target=3", [3, 5, 10, 14, 19, 28], 3, 3),
            ],
        }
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
    if algorithm == "bst_locate":
        assert target is not None
        if condition_id == "cond_ge":
            out, _, _, _ = run_bst_locate(arr, target, inclusive_left=True)
            return out
        if condition_id == "cond_gt":
            out, _, _, _ = run_bst_locate(arr, target, inclusive_left=False)
            return out
        left, right = 0, len(arr) - 1
        while left < right:
            mid = (left + right) // 2
            if arr[mid] == target:
                right = mid
            else:
                left = mid + 1
        return arr[left] if arr[left] >= target else -1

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
            f"Mission 2 patch: {next(option.code for option in spec['conditions'] if option.condition_id == selected_condition_id)} "
            f"missed this case: {next((result.label for result in test_results if result.actual_text != result.expected_text), 'the boundary rule')}."
        )

    passed = order_correct and condition_correct and all_tests_passed
    return passed, order_correct, condition_correct, test_results, mistakes


def _teach_spec(algorithm: str) -> dict[str, Any]:
    """Return deterministic concept puzzle and rubric for Mission 3 (Teach Alex the Concept)."""
    if algorithm == "bst_locate":
        return {
            "algorithm": "bst_locate",
            "concept_title": "External Binary Search Tree Invariant (k1 <= k < k2)",
            "alex_question": (
                "In external search trees, slide 12 checks `key(v) >= k` to branch left! "
                "Shouldn't an exact match `key(v) == k` go right instead?"
            ),
            "alex_misconception": (
                "I changed `key(v) >= k` to `key(v) > k` because equal values feel like they belong on the right."
            ),
            "correct_option": "opt_ge_left",
            "options": [
                TeachOptionSchema(
                    option_id="opt_gt_right",
                    label="Branch left only on key(v) > k so equal keys visit the right subtree",
                ),
                TeachOptionSchema(
                    option_id="opt_ge_left",
                    label="Keep key(v) >= k going left because the invariant puts k1 <= k < k2",
                ),
                TeachOptionSchema(
                    option_id="opt_eq_stop",
                    label="Return immediately at internal splitter node v without checking leaves",
                ),
            ],
            "explanation_prompt": (
                "Teach Alex WHY `key(v) >= k` goes left in an external search tree instead of `>`."
            ),
            "keyword_groups": [
                ("search tree invariant k1 <= k < k2", ("<=", "invariant", "invariante", "suchbaum-regel", "left", "teilbaum")),
                ("exact splitter leaf placement", ("equal", "==", "exact", "same", "splitter", "leaf", "blatt", "key(v)")),
                ("minimal key >= target", ("minimal", "smallest", "miss", "skip", "wrong subtree", "right")),
            ],
        }

    if algorithm == "insertion_sort":
        return {
            "algorithm": "insertion_sort",
            "concept_title": "Index-0 Shifting Bound in Insertion Sort",
            "alex_question": (
                "In insertion sort, I wrote `while j > 0` so `j` stays strictly positive. "
                "Why would we ever need `j >= 0`?"
            ),
            "alex_misconception": (
                "Element 0 is already at the start, so skipping `j == 0` avoids shifting off the front."
            ),
            "correct_option": "opt_ge0_shift",
            "options": [
                TeachOptionSchema(
                    option_id="opt_gt0_safe",
                    label="Keep while j > 0 so j never hits zero",
                ),
                TeachOptionSchema(
                    option_id="opt_ge0_shift",
                    label="Use while j >= 0 so index 0 is compared and shifted when key is smaller",
                ),
                TeachOptionSchema(
                    option_id="opt_gt1_fast",
                    label="Use while j > 1 because index 0 stays fixed",
                ),
            ],
            "explanation_prompt": (
                "Teach Alex WHY `j >= 0` is required and what happens to `arr[0]` without it."
            ),
            "keyword_groups": [
                ("index 0 boundary", ("index 0", "arr[0]", "first", "front", "zero", "j == 0", "j >= 0")),
                ("smallest key shifting", ("small", "shift", "move", "compare", "minimum", "key")),
                ("loop termination", ("stop", "j = -1", "j -= 1", "sorted prefix", "invariant")),
            ],
        }

    if algorithm == "binary_search_first_occurrence":
        return {
            "algorithm": "binary_search_first_occurrence",
            "concept_title": "Earliest Duplicate Search Invariant",
            "alex_question": (
                "When `arr[mid] == target`, we already found target! Why shouldn't I return `mid` right away?"
            ),
            "alex_misconception": (
                "Returning immediately on `arr[mid] == target` always finds a valid match faster."
            ),
            "correct_option": "opt_keep_left",
            "options": [
                TeachOptionSchema(
                    option_id="opt_early_ret",
                    label="Return mid immediately on the first match",
                ),
                TeachOptionSchema(
                    option_id="opt_keep_left",
                    label="Save ans = mid and set right = mid - 1 to check for earlier copies",
                ),
                TeachOptionSchema(
                    option_id="opt_keep_right",
                    label="Save ans = mid and set left = mid + 1 to find the last copy",
                ),
            ],
            "explanation_prompt": (
                "Teach Alex WHY returning `mid` early breaks duplicate queries."
            ),
            "keyword_groups": [
                ("duplicate handling", ("duplicate", "copy", "copies", "earlier", "first", "leftmost")),
                ("leftward narrowing", ("right = mid - 1", "left", "ans", "record", "save", "continue")),
                ("early return bug", ("early", "miss", "skip", "index")),
            ],
        }

    return {
        "algorithm": "binary_search",
        "concept_title": "Closed Search Intervals & Single-Element Termination",
        "alex_question": (
            "Wait: when `left == right`, only one element remains. Shouldn't I write `while left < right:` "
            "so `left == right` doesn't loop forever?"
        ),
        "alex_misconception": (
            "I fear `while left <= right:` causes an infinite loop when left and right meet."
        ),
        "correct_option": "opt_le_check",
        "options": [
            TeachOptionSchema(
                option_id="opt_lt_safe",
                label="Keep while left < right: because equal pointers loop forever",
            ),
            TeachOptionSchema(
                option_id="opt_le_check",
                label="Use while left <= right: so a 1-element interval is checked and terminates",
            ),
            TeachOptionSchema(
                option_id="opt_neq_only",
                label="Use while left != right: so bounds cross safely",
            ),
        ],
        "explanation_prompt": (
            "Teach Alex WHY `while left <= right:` checks the last element AND still stops cleanly."
        ),
        "keyword_groups": [
            ("one remaining element", ("one", "single", "last", "1-element", "left == right", "left==right", "equal", "same index")),
            ("termination on mismatch", ("mid + 1", "mid - 1", "shrink", "terminate", "stop", "exit", "no infinite", "not infinite")),
            ("skip prevention", ("skip", "miss", "check", "inclusive", "<=")),
        ],
    }


def build_teach_puzzle(
    mission_id: str = "mission_3_teach_alex",
    algorithm: str = "binary_search",
) -> TeachPuzzleSchema:
    """Build deterministic Mission 3 (Teach Alex the Concept) prompt and rule choices."""
    spec = _teach_spec(algorithm)
    return TeachPuzzleSchema(
        mission_id=mission_id,
        algorithm=spec["algorithm"],
        concept_title=spec["concept_title"],
        alex_question=spec["alex_question"],
        alex_misconception=spec["alex_misconception"],
        options=spec["options"],
        explanation_prompt=spec["explanation_prompt"],
        min_explanation_chars=20,
    )


def grade_teach_mission(
    algorithm: str,
    selected_option_id: str,
    student_explanation: str,
) -> tuple[bool, bool, bool, list[str], list[str]]:
    """Deterministically grade the learner's Mission 3 concept rule and explanation."""
    spec = _teach_spec(algorithm)
    valid_options = {opt.option_id for opt in spec["options"]}
    option_correct = selected_option_id == spec["correct_option"]

    clean_text = " ".join(student_explanation.split()).strip()
    lowered = clean_text.lower()
    matched_concepts: list[str] = []
    for concept_name, keywords in spec["keyword_groups"]:
        if any(kw in lowered for kw in keywords):
            matched_concepts.append(concept_name)

    explanation_clear = len(clean_text) >= 20 and len(matched_concepts) >= 2
    mistakes: list[str] = []

    if selected_option_id not in valid_options:
        mistakes.append(f"Mission 3 Teach Alex: unknown concept rule '{selected_option_id}'.")
    elif not option_correct:
        mistakes.append(
            f"Mission 3 misconception: {next(option.label for option in spec['options'] if option.option_id == selected_option_id)}. "
            "Trace the smallest case to see where this rule fails."
        )

    if not explanation_clear:
        mistakes.append(
            f"Mission 3 explanation: revisit {spec['concept_title']}. Explain what the rule does on a small input."
        )

    passed = option_correct and explanation_clear
    return passed, option_correct, explanation_clear, matched_concepts, mistakes


def trace_practice_guide(
    puzzle: TracePuzzleSchema, steps: list[TraceStepResultSchema]
) -> tuple[list[str], list[str]]:
    tree = puzzle.algorithm == "bst_locate"
    hints = [
        "Start with the two ends of the row. Read the number at the middle position.",
        "Go right if the middle number is smaller than the target." + (
            " In this tree, go left even when it is equal." if tree
            else " Go left if it is bigger, and stop if it matches."
        ),
        (
            "After going left, keep the middle position as the new right end. After going right, start one position past the middle."
            if tree else
            "Remove the middle position when you narrow the search. Set the left end to mid + 1 or the right end to mid - 1."
        ),
        (
            "When both ends meet, compare that last leaf with the target. Accept it if it is at least the target."
            if tree else
            "When both ends meet, one position is still in play. Check that number before deciding whether the target is missing."
        ),
    ]
    solution = []
    for step in steps:
        mid = step.expected_mid
        value = puzzle.array[mid]
        target = puzzle.target
        action = step.expected_action
        if action == "go_left":
            reason = f"{value} is {'at least' if tree else 'greater than'} {target}. Go left and set right to {mid if tree else mid - 1}."
        elif action == "go_right":
            reason = f"{value} is smaller than {target}. Go right and set left to {mid + 1}."
        elif action == "found":
            reason = (f"{value} is the first leaf at least as large as {target}." if tree
                      else f"{value} matches the target. Return position {mid}.")
        else:
            reason = f"The last candidate, {value}, does not meet the search rule. Return -1."
        solution.append(
            f"Step {step.step_number}. Search positions {step.expected_left}–{step.expected_right}. "
            f"The middle is position {mid}, which holds {value}. {reason}"
        )
    if steps and steps[-1].expected_action in {"go_left", "go_right"}:
        solution.append("The new range is empty. The search returns -1.")
    return hints, solution


def patch_practice_guide(algorithm: str) -> tuple[list[str], list[str]]:
    spec = _patch_spec(algorithm)
    first, second, _, last = (
        next(block.code for block in spec["blocks"] if block.block_id == block_id)
        for block_id in spec["canonical_order"]
    )
    condition = next(option.code for option in spec["conditions"]
                     if option.condition_id == spec["correct_condition"])
    cases = {
        "binary_search": (
            "Try a row with one number. Which rule still lets you check it?",
            "Include the case where both ends point to the same position.",
            "With [5] and target 5, both bounds start at 0. The loop runs once and returns position 0. If a value differs, moving past the midpoint shrinks the remaining range.",
        ),
        "bst_locate": (
            "What happens when the target equals the splitter? The matching leaf belongs on the left.",
            "The left branch needs to include equality.",
            "With target 10 and splitter 10, go left so the matching leaf stays in the search. A smaller target also goes left. A larger target goes right. At the final leaf, return its value if it is at least the target.",
        ),
        "insertion_sort": (
            "Imagine inserting 1 into [3, 1]. Can the code move the 3 at position 0?",
            "Allow j to reach 0 and stop comparing once it falls below 0.",
            "In [3, 1], save 1 first. Move 3 from position 0 to position 1, then put 1 in the open spot. Comparing at index 0 lets smaller values reach the front.",
        ),
        "binary_search_first_occurrence": (
            "Imagine [2, 2, 2]. The middle copy could have another copy to its left.",
            "Save the match as a backup and keep searching the positions to its left.",
            "In [2, 2, 2], the middle match is at position 1. Save it and check position 0. Replace the saved position when that copy matches, then return the saved position after searching.",
        ),
    }
    example, guard_hint, why = cases[spec["algorithm"]]
    blocks = {block.block_id: block.code for block in spec["blocks"]}
    ordered = [blocks[block_id] for block_id in spec["canonical_order"]]
    return [
        f"Start with the setup block: {first.splitlines()[0]}",
        f"Put the loop and its work after setup. The last block is: {last.splitlines()[0]}",
        example,
        f"After setup, the next block starts with {second.splitlines()[0]} {guard_hint}",
    ], [
        *[f"Block {index}. {code}" for index, code in enumerate(ordered, start=1)],
        f"Choose this condition or action: {condition}",
        why,
    ]


def teach_practice_guide(algorithm: str) -> tuple[list[str], list[str]]:
    spec = _teach_spec(algorithm)
    rule = next(option.label for option in spec["options"]
                if option.option_id == spec["correct_option"])
    examples = {
        "binary_search": (
            "Picture a row with just the number 5.",
            "Both ends point to position 0. Which rule still lets Alex check that spot?",
            "After a mismatch, moving an end past the middle leaves an empty range.",
            "When left and right are both 0, one number remains. With left <= right, we check it. If it matches, we return. If it does not match, mid + 1 or mid - 1 makes the ends cross, so the loop stops.",
        ),
        "bst_locate": (
            "Think about an exact match with the splitter.",
            "The splitter is a signpost. The matching data lives in a leaf.",
            "The left subtree contains the equal key, so equality belongs in the left branch.",
            "If the target equals splitter 10, follow the left subtree. The splitter guides the search, and the leaf holds the matching data. Using > would send an equal target right and miss that leaf.",
        ),
        "insertion_sort": (
            "Try to insert 1 into [3, 1].",
            "The 3 at position 0 has to move right to make room.",
            "Check position 0 while j is still valid. Stop when j becomes -1.",
            "Save 1 before moving anything. With j >= 0, we compare it with the 3 at index 0 and shift 3 right. Then j becomes -1, so the loop stops and we place 1 at the front.",
        ),
        "binary_search_first_occurrence": (
            "Picture three copies of the same number in a row.",
            "The first match you see can be the middle copy.",
            "Save that match, then search to its left for an earlier copy.",
            "In [2, 2, 2], the first midpoint is position 1. Save it in ans, then set right = mid - 1. Searching the left side finds the earlier 2 at position 0, which replaces the saved answer.",
        ),
    }
    example, prompt, clue, explanation = examples[spec["algorithm"]]
    return [example, prompt, clue, "Explain what the rule checks, then say what would go wrong without it."], [
        rule, explanation,
    ]
