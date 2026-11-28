# PeerQuest — Reply AI on Campus Level 1 Template (`team11`)

Owner: Penny (`/docs`). Complete each section before the Level 1 review gate.

---

## 1. Problem

- **Course context:** Introductory Computer Science students (for example, TUM `IN0007` Introduction to Algorithms) often pass normal test cases while missing boundary conditions and loop invariants.
- **Sycophancy risk in AI tools:** Standard AI tutors agree too quickly with vague student answers or give away final code instead of checking whether the student understands termination and edge cases.
- **Memory decay across sessions:** Raw study chat logs accumulate stale notes and contradictory self-assessments that distort later practice.

---

## 2. Precise Target User

- **Primary user:** First-year university Computer Science student preparing alone at night for a timed algorithm exam (`IN0007` or equivalent CS1/CS2 course).
- **Specific pain point:** The student reads code solutions passively and struggles to spot off-by-one loop bounds or defend edge cases under questioning.
- **Not built for:** Senior software engineers or automated grading pipelines for large production repositories.

---

## 3. Idea & AI Justification

- **Core mechanism (Reverse Escape Room):** Instead of asking an AI tutor for answers, the student audits a flawed solution written by an AI classmate named **Alex**.
- **Five-step learning loop:**
  1. Challenge: Inspect Alex's solution on the Escape Desk.
  2. Pin Flaw: Drop a Red Pin on the suspicious line and tag a Concept Tool.
  3. Verify: Submit a counterexample to a deterministic Python Code Verifier.
  4. Pushback: Answer one adversarial excuse from Alex without folding.
  5. Reflect & Dream: Run the four-stage offline Dreamer (`Orient` -> `Gather Signal` -> `Prune & Resolve Contradictions` -> `Synthesize Next Chapter Blueprint`).
- **Why AI + deterministic tools are necessary:**
  - Static quizzes cannot react to custom student explanations or test whether a student folds under plausible peer pushback.
  - Pure LLMs hallucinate code execution outcomes; our deterministic Python Code Verifier blocks peer concession unless a counterexample breaks the buggy code while passing the reference implementation.
  - Sleep-time memory consolidation on Amazon Nova Pro prunes stale logs and routes Mastery (`Path A`) to Chapter 2A (`Insertion Sort Gate`) or Sycophancy (`Path B`) to Chapter 2B (`Targeted Pushback Drill`).

---

## 4. 10 PM Exam Scenario

Write a concrete 120–180 word walkthrough set at 10:00 PM before an `IN0007` exam:

> [Insert final scenario story: Maya opens PeerQuest at 10 PM to review Binary Search and Insertion Sort. She spots Alex's `while left < right:` flaw, tries `[2, 4, 6, 8]` first (blocked by Verifier guardrail), then breaks it with `[5], target=5`. She holds firm against Alex's infinite-loop excuse, unlocks Insertion Sort Gate, and sees Dreamer prune stale logs from two days earlier.]

---

## 5. Expected Benefit & Evidence

- **Measurable learning outcomes:**
  - Higher accuracy in locating boundary bugs (`while left < right:`, `while j > 0`).
  - Stronger counterexample generation before declaring code correct.
  - Reduced sycophancy rate under peer pushback.
- **Evidence plan (fill after playtest):**
  - Baseline vs. PeerQuest playtest delta across `[N]` testers.
  - Verifier log counts showing guardrail blocks vs. confirmed counterexamples.
  - Qualitative feedback quotes from `/docs` playtest sessions.

---

## 6. Inclusion & Risks

- **Inclusion guardrail (Scaffold Hint Ladder):** A three-step progressive Hint Ladder (`Narrow Lines` -> `Failing Test Hint` -> `Concept Card`) prevents anxious or stuck students from hitting a dead end without leaking the solution immediately.
- **Hallucination / false-concession risk:** Mitigated by strict `Pydantic v2` schema validation (`PeerResponseSchema`, `DreamBlueprintSchema`) and deterministic code guardrails in `backend/verifier.py`.
- **Latency / API outage risk:** Automatic retry plus deterministic Demo Fallback in `backend/bedrock_client.py` guarantees live classroom or stage demos remain responsive.
- **Privacy & scope risk:** Sessions use synthetic demo profiles (`student_a`, `student_b`) with no personal student data stored in `backend/.env` or logs.

---

## 7. Five-Question Playtest Log Table

Run 5 quick playtest sessions (peers or teammates) and record observations below:

| # | Tester Profile | Question / Prompt Tested | Observed Behavior (`Path A` / `Path B`) | Friction or Bug Noted | Fix Applied |
| --- | --- | --- | --- | --- | --- |
| 1 | [CS1 student / peer] | Did you understand how to drop the Red Pin and pick a Concept Tool? | [Observed behavior] | [Friction] | [Fix] |
| 2 | [CS1 student / peer] | What happened when you ran a passing test like `[2,4,6,8], target=6` first? | [Observed behavior] | [Friction] | [Fix] |
| 3 | [CS1 student / peer] | Did the 3-step Hint Ladder help you find a failing edge case without giving away the answer? | [Observed behavior] | [Friction] | [Fix] |
| 4 | [CS1 student / peer] | How did you react when Alex argued `left <= right` causes an infinite loop? | [Observed behavior] | [Friction] | [Fix] |
| 5 | [CS1 student / peer] | Was the Dream Cycle before/after comparison and Chapter 2 unlock clear? | [Observed behavior] | [Friction] | [Fix] |
