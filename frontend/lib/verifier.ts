import type { VerifierSnapshot } from "./types";

const MAX_ARRAY = 25;
const SEARCH_BUDGET = 64;

function formatOutput(value: number | number[]): string {
  if (Array.isArray(value)) return `[${value.join(", ")}]`;
  return String(value);
}

function invalid(
  error: string,
  inputLabel: string,
): VerifierSnapshot {
  return {
    valid: false,
    error,
    actualText: "—",
    expectedText: "—",
    passed: false,
    bugConfirmed: false,
    trace: [`Input rejected: ${error}`],
    inputLabel,
    steps: 0,
  };
}

export function parseIntegerList(text: string): { ok: true; values: number[] } | { ok: false; error: string } {
  const trimmed = text.trim().replace(/^\[/, "").replace(/\]$/, "");
  if (!trimmed) return { ok: false, error: "Enter at least one integer." };
  const parts = trimmed.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return { ok: false, error: "Enter at least one integer." };
  if (parts.length > MAX_ARRAY) return { ok: false, error: `Keep test arrays at most ${MAX_ARRAY} elements.` };
  if (parts.some((part) => !/^-?\d+$/.test(part))) {
    return { ok: false, error: "Use whole numbers separated by commas, for example 3, 1, 2." };
  }
  return { ok: true, values: parts.map((part) => Number(part)) };
}

export function parseTarget(text: string): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (!/^-?\d+$/.test(trimmed)) return { ok: false, error: "Enter one whole-number target." };
  return { ok: true, value: Number(trimmed) };
}

function isSorted(values: number[]): boolean {
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] < values[i - 1]) return false;
  }
  return true;
}

function runBinarySearch(arr: number[], target: number, inclusive: boolean) {
  let left = 0;
  let right = arr.length - 1;
  const trace: string[] = [];
  let steps = 0;
  while (inclusive ? left <= right : left < right) {
    steps += 1;
    if (steps > SEARCH_BUDGET) {
      trace.push(`Stopped after ${SEARCH_BUDGET} steps at L=${left}, R=${right}`);
      return { out: -1, trace, steps, budget: true };
    }
    const mid = Math.floor((left + right) / 2);
    trace.push(`L=${left}, R=${right}, mid=${mid}, arr[mid]=${arr[mid]}`);
    if (arr[mid] === target) {
      trace.push(`Match at index ${mid}`);
      return { out: mid, trace, steps, budget: false };
    }
    if (arr[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  trace.push(`Exit at L=${left}, R=${right} → return -1`);
  return { out: -1, trace, steps, budget: false };
}

function runInsertionSort(arr: number[], includeZero: boolean) {
  const values = arr.slice();
  const trace: string[] = [];
  let steps = 0;
  for (let i = 1; i < values.length; i += 1) {
    const key = values[i];
    let j = i - 1;
    let shifts = 0;
    while ((includeZero ? j >= 0 : j > 0) && values[j] > key) {
      steps += 1;
      values[j + 1] = values[j];
      j -= 1;
      shifts += 1;
    }
    values[j + 1] = key;
    trace.push(`i=${i}, key=${key}, shifts=${shifts}, placed at ${j + 1} → [${values.join(", ")}]`);
  }
  if (values.length <= 1) trace.push(`Nothing to shift → [${values.join(", ")}]`);
  return { out: values, trace, steps, budget: false };
}

function runFirst(arr: number[], target: number, keepLeft: boolean) {
  let left = 0;
  let right = arr.length - 1;
  let ans = -1;
  const trace: string[] = [];
  let steps = 0;
  while (left <= right) {
    steps += 1;
    if (steps > SEARCH_BUDGET) {
      trace.push(`Stopped after ${SEARCH_BUDGET} steps`);
      return { out: -1, trace, steps, budget: true };
    }
    const mid = Math.floor((left + right) / 2);
    trace.push(`L=${left}, R=${right}, mid=${mid}, arr[mid]=${arr[mid]}, ans=${ans}`);
    if (arr[mid] === target) {
      if (!keepLeft) {
        trace.push(`Early return at index ${mid}`);
        return { out: mid, trace, steps, budget: false };
      }
      ans = mid;
      right = mid - 1;
    } else if (arr[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  trace.push(`Exit at L=${left}, R=${right} → return ${ans}`);
  return { out: ans, trace, steps, budget: false };
}

export function verifyCounterexample(
  algorithm: string,
  arr: number[],
  target: number | null,
  runFixed: boolean,
): VerifierSnapshot {
  const inputLabel =
    target === null ? `arr=[${arr.join(", ")}]` : `arr=[${arr.join(", ")}], target=${target}`;

  if (arr.length === 0) return invalid("Enter at least one integer.", inputLabel);
  if (algorithm === "binary_search" || algorithm === "binary_search_first_occurrence") {
    if (target === null) return invalid("This room needs a target.", inputLabel);
    if (!isSorted(arr)) {
      return invalid("Binary search needs a sorted list, low to high. Example: 1, 3, 5, 7.", inputLabel);
    }
  }

  let actual: number | number[] = -1;
  let expected: number | number[] = -1;
  let trace: string[] = [];
  let steps = 0;

  if (algorithm === "binary_search" && target !== null) {
    const buggy = runBinarySearch(arr, target, runFixed);
    const reference = runBinarySearch(arr, target, true);
    actual = buggy.out;
    expected = reference.out;
    trace = buggy.trace;
    steps = buggy.steps;
  } else if (algorithm === "insertion_sort") {
    const buggy = runInsertionSort(arr, runFixed);
    const reference = runInsertionSort(arr, true);
    actual = buggy.out;
    expected = reference.out;
    trace = buggy.trace;
    steps = buggy.steps;
  } else if (algorithm === "binary_search_first_occurrence" && target !== null) {
    const buggy = runFirst(arr, target, runFixed);
    const reference = runFirst(arr, target, true);
    actual = buggy.out;
    expected = reference.out;
    trace = buggy.trace;
    steps = buggy.steps;
  } else {
    return invalid("This room has no verifier.", inputLabel);
  }

  const passed = Array.isArray(actual)
    ? Array.isArray(expected) && actual.join(",") === expected.join(",")
    : actual === expected;

  return {
    valid: true,
    error: null,
    actualText: formatOutput(actual),
    expectedText: formatOutput(expected),
    passed,
    bugConfirmed: !runFixed && !passed,
    trace,
    inputLabel,
    steps,
  };
}
