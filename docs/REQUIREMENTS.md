# PeerQuest Simplification and Reply Redesign Requirements (`team11`)

This document tracks every bug, design requirement, scope cut, and backend change on branch `dev/simplify-reply-ui`.

## 1. Workflow and Branch Rules

We keep `master` untouched as the stable demo baseline. We place all new requirements, user interface edits, and backend changes on branch `dev/simplify-reply-ui`. We merge changes into `master` only after the team runs tests and approves the result.

Each item uses one status marker from this list:

- `[ ]` Open: We did not start this item yet.
- `[~]` Active: We work on this item in the current batch.
- `[x]` Done: We built and verified this item.
- `[-]` Dropped: The team chose to skip this item.

We append a new item ID to this file when you add a note. Then we fix one small batch and verify it before the next batch.

## 2. Domain Terms

- **Sycophancy**: Agreement by a student or an AI peer with a false excuse under social pressure.
- **Guardrail**: A strict rule in code or prompts that blocks an invalid action or a false concession.
- **Counterexample**: A concrete test input that makes buggy code return a wrong result.
- **Loop invariant**: A condition that stays true before and after every pass of a loop.
- **Red Pin**: A marker that a student places on one suspicious line of code.
- **Dreamer**: The offline memory step that prunes stale logs and selects the next focus topic.
- **RAG (Retrieval-Augmented Generation)**: A step that finds relevant text from stored notes before a model writes an answer.
- **WCAG**: Web Content Accessibility Guidelines for readable text contrast and layout access.

## 3. Verified Bugs in Screenshots and Code (`BUG-01` to `BUG-10`)

- [x] **BUG-01 — Blank text inside inputs**: Replaced dual stylesheets with one light `frontend/app/globals.css`. Text inputs now render dark `#0A2240` text on white `#FFFFFF` boxes.
- [x] **BUG-02 — Broken filter tabs on the home screen**: Removed the mismatched home filter tabs (`CUT-07`) because all weeks fit cleanly in one grid.
- [x] **BUG-03 — Broken chat layout on `/peer`**: Rebuilt `frontend/app/peer/page.tsx` with `.workspace-grid` and valid CSS classes without `overflow: hidden` clipping.
- [x] **BUG-04 — Uneven week cards and wrong text**: Built equal-height week cards on `frontend/app/page.tsx` with bottom-aligned action buttons and plain summaries.
- [x] **BUG-05 — Hidden top bar on the home screen**: Built `frontend/components/AppShell.tsx` so the top bar, student switcher, and `Reset Demo` stay visible on every route.
- [x] **BUG-06 — Raw debug text inside student screens**: Removed internal IDs, raw repo paths, and literal syntax from student cards. Moved agent traces to the optional `Agent Trace` drawer.
- [x] **BUG-07 — Crowded layout and clipped cards on small screens**: Replaced the sidebar, right column, and chase banner with one slim top bar and responsive breakpoints (`360px`, `768px`, `1024px`).
- [x] **BUG-08 — Duplicate CSS files and duplicate React providers**: Deleted `nova.css`, `SessionProvider`, `StudyProvider`, and all legacy unused components.
- [x] **BUG-09 — Overcomplex trace form in Mission 1**: Replaced the 12-field pointer grid with `WarmupMission.tsx` (`POST /weeks/{week_id}/warmup`) and 3 clear rule options.
- [x] **BUG-10 — Mission ID collision across weeks**: Added week-scoped `week_progress` inside `backend/storage.py` and `backend/main.py` so Week 1 progress never touches Week 2.

## 4. Visual, UX, and Simplification Requirements (`UX-01` to `UX-07`)

- [x] **UX-01 — Reply Light and Green design system**: Built the bright Reply palette (`#F7FAFC`, `#FFFFFF`, `#EAF5FD`, `#0A2240`, `#5CE600` highlights, dashed rule boxes, and WCAG semantic states).
- [x] **UX-02 — First screen shows all weeks clearly**: `frontend/app/page.tsx` displays all weeks in one aligned grid. Slide upload opens from `+ Add Week from Slides` in `UploadSlidesModal.tsx`.
- [x] **UX-03 — Click any week to open 3 missions**: `frontend/app/week/[weekId]/page.tsx` displays 3 equal-height missions per week (`Warmup Check`, `Catch Alex's Bug`, `Teach & Next Plan`).
- [x] **UX-04 — Much simpler examples and code**: Missions use 6–9 short lines of code, plain one-sentence goals, and two quick test presets (`Normal Case` and `Test Edge Case`).
- [x] **UX-05 — Fewer elements per screen**: Replaced the sidebar and right column with one top bar. Each mission shows two clean panels only.
- [x] **UX-06 — Online UI/UX compliance**: Enforced WCAG AA contrast, responsive mobile/tablet/desktop grids, `44px` click targets, and one unified CSS file (`frontend/app/globals.css`).
- [x] **UX-07 — Simple 2-minute live demo flow**: Kept the student switcher and `Reset Demo` in the top bar. Added optional sample-fill buttons in Mission 2 and Mission 3.

## 5. Core Product Requirements We Keep (`CORE-01` to `CORE-07`)

- [x] **CORE-01 — Reverse Escape Room loop**: `BugHuntMission.tsx` keeps Red Pin placement, Python counterexample tests, and peer pushback defense.
- [x] **CORE-02 — Deterministic Python Code Verifier and Guardrail**: `backend/verifier.py` and `backend/guardrails.py` block peer concession until Python proves a real failure.
- [x] **CORE-03 — Three-step Hint Ladder**: Placed progressive hints inside a collapsible `Hint (0/3)` drawer inside `BugHuntMission.tsx`.
- [x] **CORE-04 — Offline Dreamer consolidation**: `DreamerMission.tsx` runs 4-stage Dreamer log cleanup, updates mastery deltas, and recommends the next week.
- [x] **CORE-05 — Two demo profiles and 1-click reset**: Kept `student_a` (Maya, Path A) and `student_b` (Jonas, Path B) plus `POST /learner/{learner_id}/reset`.
- [x] **CORE-06 — Slide upload parser and AWS storage**: Kept `pypdf` extraction, DynamoDB (`team11-peerquest-memory`), S3 (`team11-peerquest-notes`), and automatic memory fallback.
- [x] **CORE-07 — Live LLM with failover and strict schemas**: Kept Amazon Bedrock Nova, OpenRouter failover, deterministic fallback, and strict Pydantic v2 validation.

## 6. Elements We Remove (`CUT-01` to `CUT-08`)

- [x] **CUT-01**: Removed the dark purple theme, skyline SVGs, moon banners, and `frontend/public/sidebar-quest.jpg`.
- [x] **CUT-02**: Removed the 6-item left sidebar, the right stats column, and the corner `Ask Alex` button.
- [x] **CUT-03**: Removed the Glitch Hound monster chase bar. Replaced it with `X / 3 missions` progress and Alex Conviction percentage.
- [x] **CUT-04**: Removed 9 redundant routes (`/challenges`, `/achievements`, `/dream`, `/quest`, `/missions`, `/play`, `/mastery`, `/review`, `/tonight`) and `prototype.html`.
- [x] **CUT-05**: Deleted all dead legacy components, unused providers (`SessionProvider`, `StudyProvider`), `frontend/data/*`, and old lib files.
- [x] **CUT-06**: Reduced each week to 3 missions and removed the 12-field Mission 1 pointer table.
- [x] **CUT-07**: Removed the 4 filter tabs on `/`.
- [x] **CUT-08**: Removed raw internal IDs and model strings from student cards.

## 7. Backend Architecture Aligned to Reply Slide (`ARCH-01` to `ARCH-08`)

- [x] **ARCH-01 — User Interface**: Slim Next.js frontend calls clean REST endpoints.
- [x] **ARCH-02 — Agent Orchestrator (`backend/orchestrator.py`)**: Runs `plan -> act -> observe` steps with a `step_budget` across tools and LLM replies.
- [x] **ARCH-03 — LLM (`backend/bedrock_client.py`)**: Uses Amazon Bedrock Nova with OpenRouter backup and deterministic fallback.
- [x] **ARCH-04 — System Prompt (`backend/prompts/`)**: Stores versioned templates (`alex_peer.md`, `dreamer.md`, `exercise_gen.md`) in Git with role, goal, rules, procedure, and output format.
- [x] **ARCH-05 — Guardrails (`backend/guardrails.py`)**: Enforces prompt-injection checks, strict Pydantic schemas, safe IDs, strict CORS origins, and non-concession rules.
- [x] **ARCH-06 — Tools (`backend/tools.py`)**: Exposes `search_notes` (RAG), `run_tests`, `grade_answer`, `generate_exercise`, and `schedule_review`.
- [x] **ARCH-07 — Memory (`backend/storage.py`)**: Stores learner profiles, week-scoped `week_progress`, notes, and agent traces in DynamoDB or memory.
- [x] **ARCH-08 — Logs and Evaluation (`backend/test_security_and_agent.py`)**: Traces every orchestrator action and validates security and agent rules automatically.

## 8. Extra Recommended Changes (`EXTRA-01` to `EXTRA-07`)

- [x] **EXTRA-01 — Single active step in Mission 2**: `BugHuntMission.tsx` shows only `1. Pin Bug`, `2. Run Test`, or `3. Defend` at one time.
- [x] **EXTRA-02 — Optional sample-fill button in demos**: Added optional sample-fill buttons in `BugHuntMission.tsx` and `DreamerMission.tsx`.
- [x] **EXTRA-03 — Connect `search_notes` to Alex chat and hints**: Wired `search_notes` RAG matches into `AgentOrchestrator` and `/peer`.
- [x] **EXTRA-04 — Collapsible Agent Trace drawer for judges**: Added `Agent Trace` drawer in `AppShell.tsx` backed by `GET /agent/traces/{learner_id}`.
- [x] **EXTRA-05 — Disable the Next.js dev indicator overlay**: Set `devIndicators: false` in `frontend/next.config.ts`.
- [x] **EXTRA-06 — Scope mission progress per week**: Stored completion inside `week_progress[week_id]`.
- [x] **UX-08 — Compact Study Notes cards on `/progress`**: Capped saved note previews to 200 characters with a bounded `Show more` toggle instead of full 20 KB dumps.
- [x] **UX-09 — Distinct lecture weeks (Weeks 6, 7, 8)**: Base weeks teach `Week 6: Priority Queues & Binary Heaps`, `Week 7: Search Trees (BST & AVL)`, and `Week 8: Hashing & Linear Probing`, each with Missions 1, 2, and 3.
- [x] **UX-10 — Slide-grounded custom puzzles on upload (Option 2)**: Removed `"Search Trees"` default theme and built custom Mission 1 Warmup and Mission 3 Teach questions from uploaded slides.
- [x] **CUT-09 — Remove standalone chatbot (`/peer`)**: Deleted `frontend/app/peer` and removed `Ask Alex` from top navigation.
- [-] **EXTRA-07 — Consolidate backend endpoints**: Kept older endpoints intact so `test_core.py` and `test_storage.py` stay backward-compatible. New UI calls the simplified `/weeks/*`, `/session/*`, `/notes/*`, and `/agent/*` routes.

## 9. Notes and Change Log

| Date | Note Source | Summary | Status |
| --- | --- | --- | --- |
| 2026-11-28 | User notes and 3 screenshots | Created branch `dev/simplify-reply-ui` and logged `BUG-01`–`BUG-10`, `UX-01`–`UX-07`, `CORE-01`–`CORE-07`, `CUT-01`–`CUT-08`, and `ARCH-01`–`ARCH-08`. | Done |
| 2026-11-28 | User request for full build and security tests | Built Reply backend modules, security hardening, Reply light-green 3-mission frontend, and `test_security_and_agent.py`. | Done |
| 2026-11-28 | User request for Weeks 6-8, custom slide quizzes, compact notes, and no chatbot | Added `min_heap_sift_down` and `hash_linear_probing` verifiers, Weeks 6-8 default flow, Option 2 custom slide Warmup and Teach puzzles, compact `/progress` note cards, and deleted `/peer`. | Done |
