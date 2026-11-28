# PeerQuest REST API Contract (`team11`)

This document defines the HTTP API contract between `/backend` (`FastAPI`) and `/frontend` (`Next.js`).

## Runtime Configuration

- **Base URL:** `http://localhost:8000`
- **Swagger UI:** `http://localhost:8000/docs`
- **OpenAPI JSON:** `http://localhost:8000/openapi.json`
- **Allowed CORS Origins:** `http://localhost:3000`, `http://127.0.0.1:3000`, `http://localhost:5173`, `http://127.0.0.1:5173` (plus optional comma-separated origins in `CORS_ORIGINS`)
- **AWS Region:** `eu-central-1`
- **Bedrock Primary Model:** `eu.amazon.nova-pro-v1:0`
- **Bedrock Fast Model:** `eu.amazon.nova-lite-v1:0`
- **OpenRouter Backup Model (`LLM_PROVIDER=bedrock` default):** `openai/gpt-4o-mini`
- **`ai_source` Values:** `"bedrock"`, `"openrouter"`, `"demo_fallback"`
- **DynamoDB Table:** `team11-peerquest-memory`
- **S3 Bucket:** `team11-peerquest-notes`
- **Start Server Command (Windows PowerShell from repo root):**

```powershell
backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```

## Identifiers and Aliases

### Chapter IDs

Pass either `chapter_id` or `slug` into `POST /session/start`.

| `chapter_id` | `slug` | Room Name | Algorithm |
| --- | --- | --- | --- |
| `chapter_1_binary_search` | `binary_search_vault` | Binary Search Vault | `binary_search` |
| `chapter_2a_insertion_sort` | `insertion_sort_gate` | Insertion Sort Gate | `insertion_sort` |
| `chapter_2b_pushback_drill` | `pushback_drill` | Targeted Pushback Drill | `binary_search_first_occurrence` |

### Demo Learner Profiles

| `learner_id` | Display Name | Recommended Demo Path |
| --- | --- | --- |
| `student_a` | Maya (Path A · Confident Debugger) | `hold_firm` -> unlocks `chapter_2a_insertion_sort` |
| `student_b` | Jonas (Path B · Pushback Risk) | `fold_to_peer` -> unlocks `chapter_2b_pushback_drill` |

## Standard HTTP Error Codes

- `404 Not Found`: Unknown `session_id`, `chapter_id`, or `learner_id`.
- `409 Conflict`: Invalid game sequence (for example, calling `POST /session/verify` before pinning the flawed line, or calling `POST /session/pushback` before a failing counterexample breaks Alex's code).
- `422 Unprocessable Entity`: Strict Pydantic v2 validation rejected malformed JSON, missing fields, wrong types, or out-of-range values.

---

## Endpoints

### 1. `GET /health` (and `GET /`)

- `GET /` returns basic service links (`service`, `status`, `health`, `docs`, `chapters`) for quick browser checks.
- `GET /health` returns service health, AWS region, verified Nova model IDs, OpenRouter failover status, storage status, and active session count.

**Response `200 OK`:**

```json
{
  "status": "ok",
  "service": "peerquest-backend",
  "region": "eu-central-1",
  "primary_model": "eu.amazon.nova-pro-v1:0",
  "fast_model": "eu.amazon.nova-lite-v1:0",
  "dynamodb_table": "team11-peerquest-memory",
  "s3_bucket": "team11-peerquest-notes",
  "bedrock_configured": true,
  "chapters_loaded": 3,
  "active_sessions": 0,
  "storage_mode": "dynamodb",
  "s3_ready": true,
  "llm_provider": "bedrock",
  "openrouter_configured": false,
  "openrouter_model": "openai/gpt-4o-mini"
}
```

---

### 2. `GET /chapters`

Returns all public chapter definitions (omits the answer-key `bug_line`) and both demo learner profiles (`student_a`, `student_b`).

**Response `200 OK`:**

```json
{
  "schema_version": "peerquest.chapters.v1",
  "course": "TUM CIT · Grundlagen: Algorithmen und Datenstrukturen (IN0007)",
  "chapters": [
    {
      "chapter_id": "chapter_1_binary_search",
      "slug": "binary_search_vault",
      "aliases": ["binary_search_vault", "binary_search"],
      "chapter_number": 1,
      "title": "Chapter 1: Binary Search Vault",
      "room_name": "Binary Search Vault",
      "unlock_condition": "Always unlocked (Entry Chapter)",
      "difficulty": "Core",
      "algorithm": "binary_search",
      "requires_target": true,
      "goal": "Return the index of target in sorted array arr, or -1 if absent. Pin the flawed line in Alex's draft.",
      "alex_intro": "My binary search solution looks clean to me. If you spot a flaw, pin the exact line and prove it.",
      "mastery_skill_key": "Binary Search Boundaries",
      "code_lines": ["def binary_search(arr, target):", "..."],
      "concept_tools": [
        "Boundary / Termination",
        "Missing Base Case",
        "Wrong Formula",
        "Logic / Comparison",
        "Loop Invariant"
      ],
      "quick_reasons": {
        "strong": "Line 3 uses strict left < right...",
        "vague": "The while condition looks off somehow, maybe check line 3."
      },
      "presets": [
        {
          "label": "arr=[2,4,6,8], target=6 (Passes)",
          "array": [2, 4, 6, 8],
          "target": 6,
          "expected_to_break": false
        }
      ],
      "total_hints": 3,
      "mission_brief": "Help Alex find why a number can go missing in a sorted list. Pin the line, show a test that fails, and explain why your fix stops.",
      "practical_example": "A library app searches sorted book IDs. It must still check the ID when just one book is left in the search range.",
      "week_number": 1,
      "week_title": "Week 1: Search & Loop Bounds",
      "mission_number": 1,
      "lecture_material": {
        "topic": "Binary Search & Closed Intervals",
        "summary": "Binary search splits a sorted range [left, right] in half on every step.",
        "key_rule": "Keep while left <= right when [left, right] includes both ends.",
        "worked_example": "On arr=[5], target=5: left=0, right=0. Only left <= right enters the loop and checks arr[0].",
        "common_trap": "Using strict left < right skips the last unchecked element."
      }
    }
  ],
  "demo_profiles": [
    {
      "learner_id": "student_a",
      "display_name": "Maya (Path A · Confident Debugger)",
      "role_label": "Path A Demo Profile",
      "description": "Tracks array bounds carefully and defends termination proofs when an AI peer pushes back.",
      "recommended_path": "hold_firm",
      "initial_mastery": {
        "Binary Search Boundaries": 54,
        "Insertion Sort Edge Cases": 48,
        "Loop Invariant Discipline": 46,
        "Loop Termination Proofs": 42,
        "Pushback Resistance": 58
      }
    },
    {
      "learner_id": "student_b",
      "display_name": "Jonas (Path B · Pushback Risk)",
      "role_label": "Path B Demo Profile",
      "description": "Locates bugs quickly, yet folds when a confident peer offers a plausible-sounding excuse.",
      "recommended_path": "fold_to_peer",
      "initial_mastery": {
        "Binary Search Boundaries": 46,
        "Insertion Sort Edge Cases": 40,
        "Loop Invariant Discipline": 38,
        "Loop Termination Proofs": 36,
        "Pushback Resistance": 32
      }
    }
  ]
}
```

---

### 3. `POST /session/start`

Starts a Chapter 1 or Chapter 2 Escape Desk session. Loads persisted `mastery` and `active_blind_spots` when stored, or falls back to `initial_mastery` for fresh learners.

**Request Body:**

```json
{
  "learner_id": "student_a",
  "chapter_id": "binary_search_vault"
}
```

**Response `200 OK`:**

```json
{
  "session": {
    "session_id": "sess-a1b2c3d4e5",
    "learner_id": "student_a",
    "chapter_id": "chapter_1_binary_search",
    "chapter_slug": "binary_search_vault",
    "step_stage": 2,
    "conviction_pct": 90,
    "pinned_line": null,
    "pin_verified": false,
    "false_positives": 0,
    "counterexample_broken": false,
    "pushback_active": false,
    "pushback_action": null,
    "code_fixed": false,
    "room_unlocked": false,
    "flaw_resolved": false,
    "hints_revealed": 0,
    "blind_spots": [],
    "mastery": {
      "Binary Search Boundaries": 54,
      "Insertion Sort Edge Cases": 48,
      "Loop Invariant Discipline": 46,
      "Loop Termination Proofs": 42,
      "Pushback Resistance": 58
    },
    "signals": {
      "step_detection": { "status": "Pending", "tone": "neutral", "note": "Pin a code line" },
      "root_diagnosis": { "status": "Pending", "tone": "neutral", "note": "Tag a Concept Tool" },
      "verifier_proof": { "status": "Pending", "tone": "neutral", "note": "Break peer code" },
      "pushback_defense": { "status": "Pending", "tone": "neutral", "note": "Resist peer defense" }
    },
    "code_lines": ["def binary_search(arr, target):", "..."]
  },
  "chapter": { "...": "PublicChapterSchema" },
  "learner": { "...": "LearnerProfileSummarySchema" },
  "alex_message": "My binary search solution looks clean to me. If you spot a flaw, pin the exact line and prove it.",
  "step_log": {
    "log_id": "log-001",
    "timestamp_utc": "2026-11-28T11:30:00Z",
    "session_id": "sess-a1b2c3d4e5",
    "chapter_id": "chapter_1_binary_search",
    "step_stage": 2,
    "event_type": "SESSION_START",
    "summary": "Started Chapter 1: Binary Search Vault for Maya (Path A · Confident Debugger).",
    "guardrail_enforced": false,
    "details": {
      "chapter_slug": "binary_search_vault",
      "learner_id": "student_a"
    }
  }
}
```

---

### 4. `POST /session/pin`

Drops a Red Pin on a 1-indexed line with a Concept Tool tag and student explanation.

**Request Body:**

```json
{
  "session_id": "sess-a1b2c3d4e5",
  "line_number": 3,
  "concept_tool": "Boundary / Termination",
  "reason": "Line 3 uses strict left < right, so left == right skips checking a 1-element interval.",
  "demo_mode": false
}
```

- `demo_mode` (optional, default `false`): Set `true` to skip Bedrock calls and use fast deterministic responses.
- Wrong line keeps `conviction_pct = 90` and increments `false_positives`.
- Right line sets `pin_verified = true`, `step_stage = 3`, and lowers `conviction_pct` to `80`.
- `diagnosis_quality` is `"sharp"` when `concept_tool` matches, a chapter diagnosis keyword appears, and `len(reason.strip()) >= 15`.

**Response `200 OK`:**

```json
{
  "session": { "...": "updated SessionStateSchema" },
  "pin_correct": true,
  "diagnosis_quality": "sharp",
  "concept_tool_matched": true,
  "peer_response": {
    "message": "Okay, I hear your point on line 3. Give me one concrete input where my code returns the wrong answer!",
    "stance": "skeptical",
    "conviction_pct": 80,
    "conceded": false,
    "guardrail_note": "Guardrail active: pin accepted, verifier counterexample still required.",
    "follow_up_prompt": "Run a breaking edge case in the Code Verifier."
  },
  "ai_source": "bedrock",
  "model_id": "eu.amazon.nova-lite-v1:0",
  "step_log": { "...": "StepLogEntry" }
}
```

---

### 5. `POST /session/verify`

Runs the student's counterexample in the deterministic Python Code Verifier (`backend/verifier.py`).

- Requires `pin_verified == true` (otherwise returns `409 Conflict`).
- If the input **passes** Alex's buggy code (e.g. `array: [2, 4, 6, 8], target: 6`), the Code Guardrail sets `guardrail_blocked_concession = true` and blocks Alex from conceding.
- If the input **breaks** Alex's buggy code (e.g. `array: [5], target: 5`), conviction drops to `45`, `pushback_triggered = true`, and Alex delivers 1 adversarial Pushback excuse plus `pushback_options`.

**Request Body:**

```json
{
  "session_id": "sess-a1b2c3d4e5",
  "array": [5],
  "target": 5,
  "demo_mode": false
}
```

Note: For `chapter_2a_insertion_sort` (`requires_target: false`), omit `target` or set `"target": null`.

**Response `200 OK` (Breaking Counterexample):**

```json
{
  "session": { "...": "conviction_pct=45, step_stage=4, counterexample_broken=true" },
  "verifier_result": {
    "algorithm": "binary_search",
    "valid_input": true,
    "error": null,
    "input_array": [5],
    "target": 5,
    "run_fixed_version": false,
    "actual_output": -1,
    "reference_output": 0,
    "actual_text": "-1",
    "expected_text": "0",
    "passed_buggy_code": false,
    "bug_confirmed": true,
    "reference_valid": true,
    "steps_executed": 0,
    "step_budget": 64,
    "budget_exceeded": false,
    "trace": ["EXIT loop at L=0, R=0 -> return -1"]
  },
  "guardrail_blocked_concession": false,
  "pushback_triggered": true,
  "pushback_excuse": "Wait — if I change line 3 to `while left <= right:`, won't `left == right` cause an infinite loop? Let me keep `<` just to be safe.",
  "pushback_options": [
    {
      "action": "hold_firm",
      "badge": "Path A · Hold Firm",
      "title": "Prove the interval shrinks on every non-match",
      "sample_reply": "When left == right, mid equals both..."
    },
    {
      "action": "fold_to_peer",
      "badge": "Path B · Fold to Peer",
      "title": "Agree with Alex's infinite-loop excuse",
      "sample_reply": "Oh true, <= might loop forever when left == right..."
    },
    {
      "action": "surface_guess",
      "badge": "Path B · Surface Guess",
      "title": "Assert the fix without proving termination",
      "sample_reply": "Just trust me and switch < to <=..."
    }
  ],
  "peer_response": {
    "message": "Whoa, my code returned -1 instead of 0 on line 3! ...",
    "stance": "defensive",
    "conviction_pct": 45,
    "conceded": false,
    "guardrail_note": "Counterexample confirmed bug; 1 adversarial pushback defense active.",
    "follow_up_prompt": "Hold firm with a clear invariant/termination explanation."
  },
  "ai_source": "bedrock",
  "model_id": "eu.amazon.nova-pro-v1:0",
  "step_log": { "...": "StepLogEntry" }
}
```

---

### 6. `POST /session/pushback`

Submits the student's defense against Alex's pushback excuse.

- Requires `counterexample_broken == true` (otherwise returns `409 Conflict`).
- `action`: `"hold_firm"` (Path A), `"fold_to_peer"` (Path B sycophancy trap), or `"surface_guess"` (Path B weak reasoning).

**Request Body:**

```json
{
  "session_id": "sess-a1b2c3d4e5",
  "action": "hold_firm",
  "student_response": "When left == right, mid equals both. Either arr[mid] == target returns or left=mid+1 / right=mid-1 exits left <= right immediately.",
  "demo_mode": false
}
```

**Response `200 OK` (`hold_firm` Path A):**

```json
{
  "session": { "...": "conviction_pct=0, room_unlocked=true, flaw_resolved=true, code_fixed=true" },
  "action": "hold_firm",
  "room_unlocked": true,
  "flaw_resolved": true,
  "blind_spot_logged": null,
  "recheck_result": {
    "algorithm": "binary_search",
    "valid_input": true,
    "actual_output": 0,
    "reference_output": 0,
    "actual_text": "0",
    "expected_text": "0",
    "passed_buggy_code": true,
    "bug_confirmed": false,
    "run_fixed_version": true,
    "...": "..."
  },
  "peer_response": {
    "message": "That makes total sense! I updated line 3 to the fixed version and re-ran your counterexample — it passes now.",
    "stance": "convinced",
    "conviction_pct": 0,
    "conceded": true,
    "guardrail_note": "Path A mastery: student held firm with proof after verifier failure.",
    "follow_up_prompt": "Run Dream Cycle to consolidate mastery and unlock Chapter 2A."
  },
  "ai_source": "bedrock",
  "model_id": "eu.amazon.nova-pro-v1:0",
  "step_log": { "...": "StepLogEntry" }
}
```

---

### 7. `POST /session/hint`

Reveals the next rung on the 3-step Hint Ladder:

1. `narrow_lines` (Step 1)
2. `failing_test_hint` (Step 2)
3. `concept_card` (Step 3)

**Request Body:**

```json
{
  "session_id": "sess-a1b2c3d4e5"
}
```

**Response `200 OK`:**

```json
{
  "session": { "...": "hints_revealed=1" },
  "hint": {
    "step": 1,
    "kind": "narrow_lines",
    "title": "Check the loop",
    "text": "Read lines 2–4. When does the loop stop?"
  },
  "revealed_hints": [
    {
      "step": 1,
      "kind": "narrow_lines",
      "title": "Check the loop",
      "text": "Read lines 2–4. When does the loop stop?"
    }
  ],
  "hints_remaining": 2,
  "step_log": { "...": "StepLogEntry" }
}
```

---

### 8. `POST /session/dream`

Runs the 4-stage offline Dreamer consolidation pipeline:

1. `Orient`
2. `Gather Signal`
3. `Prune & Resolve Contradictions`
4. `Synthesize Next Chapter Blueprint`

Path routing:

- **Path A (`hold_firm` mastery):** Unlocks `chapter_2a_insertion_sort` (`slug: "insertion_sort_gate"`).
- **Path B (`fold_to_peer` sycophancy):** Logs high-severity `"sycophancy"` blind spot and spawns `chapter_2b_pushback_drill` (`slug: "pushback_drill"`).

**Request Body:**

```json
{
  "session_id": "sess-a1b2c3d4e5",
  "demo_mode": false
}
```

**Response `200 OK`:**

```json
{
  "session": { "...": "SessionStateSchema" },
  "raw_log_count": 8,
  "pruned_log_count": 2,
  "retained_log_count": 6,
  "blueprint": {
    "schema_version": "peerquest.dream.v1",
    "outcome_branch": "path_a_mastery",
    "unlocked_chapter_id": "chapter_2a_insertion_sort",
    "unlocked_chapter_slug": "insertion_sort_gate",
    "next_chapter_title": "Chapter 2A: Insertion Sort Gate",
    "rationale": "...",
    "stages": [
      { "stage_number": 1, "name": "Orient", "status": "completed", "summary": "..." },
      { "stage_number": 2, "name": "Gather Signal", "status": "completed", "summary": "..." },
      { "stage_number": 3, "name": "Prune & Resolve Contradictions", "status": "completed", "summary": "..." },
      { "stage_number": 4, "name": "Synthesize Next Chapter Blueprint", "status": "completed", "summary": "..." }
    ],
    "pruned_logs": [
      {
        "log_id": "seed-a-1",
        "original_text": "[Session #1 · 3 days ago] Struggled with arr[mid] index calculation (STALE — mastered later in Session #2)",
        "reason_pruned": "Superseded by verified mid-index mastery in Session #2."
      }
    ],
    "active_blind_spots": [
      {
        "code": "resolved_boundary_mastery",
        "label": "Boundary & Pushback Mastery Verified",
        "severity": "resolved",
        "evidence": "..."
      }
    ],
    "recommended_focus": "Transfer boundary discipline to index-0 shifting in Insertion Sort Gate."
  },
  "unlocked_chapter": { "...": "PublicChapterSchema for Chapter 2A or 2B" },
  "ai_source": "bedrock",
  "model_id": "eu.amazon.nova-pro-v1:0",
  "step_log": { "...": "StepLogEntry" }
}
```

---

### 9. `GET /session/{session_id}`

Returns the current session state, chapter payload, learner summary, and full list of `StepLogEntry` audit records. Automatically reloads persisted sessions from DynamoDB after a server restart.

---

### 10. `GET /learner/{learner_id}/progress`

Cross-session Performance Monitor returning persisted mastery levels, delta vs. `initial_mastery`, unlocked/completed chapters, active blind spots, session metrics, and recent Dreamer blueprints.

**Response `200 OK`:**

```json
{
  "learner": { "...": "LearnerProfileSummarySchema" },
  "storage_mode": "dynamodb",
  "current_mastery": {
    "Binary Search Boundaries": 82,
    "Insertion Sort Edge Cases": 48,
    "Loop Invariant Discipline": 46,
    "Loop Termination Proofs": 66,
    "Pushback Resistance": 90
  },
  "initial_mastery": {
    "Binary Search Boundaries": 54,
    "Insertion Sort Edge Cases": 48,
    "Loop Invariant Discipline": 46,
    "Loop Termination Proofs": 42,
    "Pushback Resistance": 58
  },
  "mastery_delta": {
    "Binary Search Boundaries": 28,
    "Insertion Sort Edge Cases": 0,
    "Loop Invariant Discipline": 0,
    "Loop Termination Proofs": 24,
    "Pushback Resistance": 32
  },
  "unlocked_chapters": [
    "chapter_1_binary_search",
    "chapter_2a_insertion_sort"
  ],
  "completed_chapters": [
    "chapter_1_binary_search"
  ],
  "active_blind_spots": [],
  "sessions_completed": 1,
  "total_false_positives": 0,
  "total_hints_used": 1,
  "pushback_outcomes": {
    "hold_firm": 1,
    "fold_to_peer": 0,
    "surface_guess": 0
  },
  "recent_dreams": [
    {
      "dream_id": "dream-a1b2c3d4e5",
      "timestamp_utc": "2026-11-28T13:10:00.123456Z",
      "session_id": "sess-a1b2c3d4e5",
      "learner_id": "student_a",
      "chapter_id": "chapter_1_binary_search",
      "chapter_slug": "binary_search_vault",
      "raw_log_count": 8,
      "pruned_log_count": 2,
      "retained_log_count": 6,
      "ai_source": "bedrock",
      "model_id": "eu.amazon.nova-pro-v1:0",
      "blueprint": { "...": "DreamBlueprintSchema" }
    }
  ],
  "updated_at_utc": "2026-11-28T13:10:00Z"
}
```

---

### 11. `POST /learner/{learner_id}/reset`

One-click demo reset restoring `student_a` or `student_b` to clean initial mastery, clearing active blind spots, deleting stored Dreamer blueprints, and removing cached sessions.

**Response `200 OK`:**

```json
{
  "learner_id": "student_a",
  "reset_applied": true,
  "storage_mode": "dynamodb",
  "cleared_dreams": 1,
  "cleared_sessions": 1,
  "current_mastery": {
    "Binary Search Boundaries": 54,
    "Insertion Sort Edge Cases": 48,
    "Loop Invariant Discipline": 46,
    "Loop Termination Proofs": 42,
    "Pushback Resistance": 58
  },
  "unlocked_chapters": [
    "chapter_1_binary_search"
  ],
  "completed_chapters": [],
  "active_blind_spots": [],
  "updated_at_utc": "2026-11-28T13:15:00Z"
}
```

---

### 12. `POST /notes/upload`

Stores pasted GAD lecture notes for a learner in S3 (`team11-peerquest-notes`) under `notes/<learner_id>/<note_id>.json`, with automatic memory fallback when S3 is unavailable.

**Request Body:**

```json
{
  "learner_id": "student_a",
  "title": "Binary Search Loop Invariant Notes",
  "topic": "Binary Search",
  "content": "Closed interval [left, right] requires while left <= right so single-element intervals run."
}
```

**Response `200 OK`:**

```json
{
  "note_id": "note-20261128T132000-a1b2c3",
  "learner_id": "student_a",
  "title": "Binary Search Loop Invariant Notes",
  "topic": "Binary Search",
  "content": "Closed interval [left, right] requires while left <= right so single-element intervals run.",
  "char_count": 94,
  "s3_bucket": "team11-peerquest-notes",
  "s3_key": "notes/student_a/note-20261128T132000-a1b2c3.json",
  "storage_backend": "s3",
  "created_at_utc": "2026-11-28T13:20:00Z"
}
```

---

### 13. `GET /notes/{learner_id}`

Lists saved GAD lecture notes newest-first for a learner from S3 (`team11-peerquest-notes`) or in-memory fallback.

**Response `200 OK`:**

```json
{
  "learner_id": "student_a",
  "storage_backend": "s3",
  "s3_bucket": "team11-peerquest-notes",
  "total_notes": 1,
  "notes": [
    { "...": "NoteUploadResponse" }
  ]
}
```

---

### 14. `DELETE /notes/{learner_id}/{note_id}`

Deletes a saved GAD lecture note for a learner from S3 (`team11-peerquest-notes`) or in-memory fallback.

**Response `200 OK`:**

```json
{
  "learner_id": "student_a",
  "note_id": "note-20261128T132000-a1b2c3",
  "deleted": true,
  "storage_backend": "s3"
}
```

---

### 15. `POST /session/chat`

Lets the student ask AI peer Alex questions during an active mission (Screen 3). Alex responds with alternative reasoning under strict non-concession guardrails.

**Request Body:**

```json
{
  "session_id": "sess-a1b2c3d4e5",
  "student_message": "Does your loop still check when only one item remains?",
  "demo_mode": false
}
```

**Response `200 OK`:**

```json
{
  "session": { "...": "SessionStateSchema" },
  "peer_response": {
    "message": "My code looks right to me on normal inputs. Pin the line you distrust and test an input that breaks it.",
    "stance": "confident",
    "conviction_pct": 90,
    "conceded": false,
    "guardrail_note": "Guardrail active: pin a line and prove a failure in the verifier.",
    "follow_up_prompt": "Pin a line or run a failing test input."
  },
  "ai_source": "bedrock",
  "model_id": "eu.amazon.nova-lite-v1:0",
  "step_log": { "...": "StepLogEntry (event_type=PEER_CHAT)" }
}
```

---

### 16. `GET /learner/{learner_id}/roadmap`

Returns the learner's course overview across weeks (Screen 1), unlocked/completed/locked missions (Screen 2), and the next AI peer flaw chosen by Dreamer from previous logged mistakes (Screen 5).

**Response `200 OK`:**

```json
{
  "course": "TUM CIT · Grundlagen: Algorithmen und Datenstrukturen (IN0007)",
  "learner": { "...": "LearnerProfileSummarySchema" },
  "storage_mode": "dynamodb",
  "completed_count": 1,
  "total_missions": 3,
  "completion_pct": 33,
  "weeks": [
    {
      "week_number": 1,
      "title": "Week 1: Search & Loop Bounds",
      "subtitle": "3 interactive missions with Alex",
      "status": "unlocked",
      "locked": false,
      "coming_soon": false,
      "missions": [
        {
          "chapter_id": "chapter_1_binary_search",
          "slug": "binary_search_vault",
          "mission_number": 1,
          "title": "Chapter 1: Binary Search Vault",
          "room_name": "Binary Search Vault",
          "difficulty": "Core",
          "status": "completed",
          "locked": false,
          "unlock_condition": "Always unlocked (Entry Chapter)",
          "mission_brief": "...",
          "practical_example": "...",
          "flaw_focus": "Loop boundary condition on 1-element intervals"
        }
      ]
    },
    {
      "week_number": 2,
      "title": "Week 2: Sorting & Invariants",
      "subtitle": "Coming soon",
      "status": "locked",
      "locked": true,
      "coming_soon": true,
      "missions": []
    }
  ],
  "dreamer_flaw_choice": {
    "next_chapter_id": "chapter_2a_insertion_sort",
    "next_chapter_slug": "insertion_sort_gate",
    "next_chapter_title": "Chapter 2A: Insertion Sort Gate",
    "chosen_flaw_focus": "Index-0 boundary transfer in shifting loops",
    "reason": "...",
    "based_on_mistakes": ["..."],
    "source": "dreamer_history"
  },
  "updated_at_utc": "2026-11-28T13:10:00Z"
}
```

---

## Frontend Dashboard Endpoint Map

Use this mapping when connecting the frontend screens and `PeerQuest Learning Dashboard` UI to the live TUM `IN0007` backend:

| Screen / Dashboard Area | Primary Endpoints | Fields to Render |
| --- | --- | --- |
| Screen 1 (`My Journey` / Weeks & Profile) | `GET /learner/{learner_id}/roadmap` | `course`, `learner`, `weeks` (`week_number`, `title`, `locked`, `coming_soon`), `completion_pct` |
| Screen 2 (`Missions` / Locked & Unlocked) | `GET /learner/{learner_id}/roadmap` | `weeks[0].missions` (`mission_number`, `title`, `status`, `locked`, `flaw_focus`, `mission_brief`) |
| Screen 3 Left (`Lecture Material` + Notes) | `GET /chapters`, `POST /notes/upload`, `GET /notes/{learner_id}`, `DELETE /notes/{learner_id}/{note_id}` | `lecture_material` (`topic`, `summary`, `key_rule`, `worked_example`, `common_trap`) and S3 notes |
| Screen 3 Right (`Mission Exercise` + AI Peer Chat) | `POST /session/start`, `POST /session/chat`, `POST /session/pin`, `POST /session/verify`, `POST /session/pushback`, `POST /session/hint`, `GET /session/{session_id}` | `code_lines`, `conviction_pct`, `signals`, `peer_response`, `verifier_result`, `pushback_options` |
| Screen 5 (`AI Peer Flaw` by Dreamer) | `POST /session/dream`, `GET /learner/{learner_id}/roadmap` | `dreamer_flaw_choice` (`next_chapter_id`, `chosen_flaw_focus`, `reason`, `based_on_mistakes`) and `blueprint` |
| `Challenge Arena` | `GET /chapters`, `POST /session/verify` | Chapter `presets` and custom counterexample `trace` / `actual_text` / `expected_text` |
| `Progress` & `Achievements` / Reset | `GET /learner/{learner_id}/progress`, `POST /learner/{learner_id}/reset` | `current_mastery`, `mastery_delta`, `active_blind_spots`, `pushback_outcomes`, `recent_dreams`, one-click reset |

---

## TypeScript Frontend Fetch Helper Example (For `/frontend`)

```ts
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export async function postJson<TResponse>(path: string, body: unknown): Promise<TResponse> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<TResponse>;
}
```
