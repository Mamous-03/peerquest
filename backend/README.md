# PeerQuest backend

The backend turns an uploaded lecture into a four-door chapter, grades the doors in Python, and lets Dreamer name the weakness for the last door. The Next.js app keeps its current screens. It already calls the routes below, so the game flow stays connected without a UI change.

## Student flow

1. **Upload.** `POST /chapters/generate` accepts a lecture file and an optional exercise sheet (`.pdf`, `.txt`, `.md`). PyMuPDF reads the PDF first. pypdf is the fallback. A scanned PDF with no text returns an OCR error instead of a fake chapter. Story generation uses temperature `0`.
2. **Course.** The parser picks topics and one grader algorithm (`binary_search`, `insertion_sort`, `binary_search_first_occurrence`, or `bst_locate`). The model writes the four-mission story. The puzzles come from the deterministic verifier.
3. **Missions, in order.**
   - `POST /mission/trace` opens Door 1. A pass unlocks Door 2.
   - `POST /mission/patch` runs three fixed tests. A pass unlocks Door 3.
   - `POST /mission/teach` grades the concept. Alex's reply is written only after that grade. A pass unlocks Door 4.
   - `POST /session/start`, then pin, verify, and pushback, play Door 4. `POST /session/dream` consolidates the run.
4. **Dreamer.** Mistakes from the first three doors are collected, de-duplicated, and ranked:

   `priority = 0.5 * frequency + 0.3 * severity + 0.2 * recency`

   Each term is normalized to `0..1`. The highest weakness chooses the boss chapter. The boss is always a chapter the verifier can grade.

A locked door returns HTTP `409`. Sending the same pass again does not duplicate completion.

## Frontend connection

The app reads and writes these routes. Do not rename them.

| Frontend call | Route |
| --- | --- |
| Health and course list | `GET /health`, `GET /chapters` |
| Roadmap, progress, notes | `GET /learner/{id}/roadmap`, `GET /learner/{id}/progress`, `GET /notes/{id}` |
| Upload slides | `POST /chapters/generate` |
| Doors 1–3 | `POST /mission/trace`, `POST /mission/patch`, `POST /mission/teach` |
| Door 4 and Alex | `POST /session/start`, `/session/pin`, `/session/verify`, `/session/pushback`, `/session/chat`, `/session/dream` |
| Reset a demo profile | `POST /learner/{id}/reset` |

Demo profiles are `student_a` and `student_b`.

The same handlers are also mounted at `/mission/teach-alex`, `/progress/{learner_id}`, `/reset/{learner_id}`, and `/dreamer/generate`.

## Layout

| Path | Job |
| --- | --- |
| `main.py` | HTTP routes the frontend calls |
| `state_machine.py` | Door order, monster distance, idempotent completion |
| `verifier.py` | Mission 1–4 graders. No arbitrary student code is executed |
| `dreamer.py` | Collect, clean, analyze, select |
| `parser.py` | PDF, TXT, and MD extraction |
| `schemas.py` | Pydantic request and response models |
| `bedrock_client.py` | Bedrock, then OpenRouter, then a local fallback. Temperature is `0` |
| `ai/` | Provider import path |
| `agents/` | Course, chapter, Alex, and Dreamer services |
| `tools/` | The only operations an agent may call |
| `services/` | Door guard and upload brief |
| `storage.py` | DynamoDB and S3, with an in-memory fallback |
| `persistence/` | Import path for the same store |

Alex never decides whether a technical answer is correct. The verifier does.

## Setup and run

From the repository root in PowerShell:

```powershell
py -3 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
copy backend\.env.example backend\.env
```

Put AWS keys in `backend/.env` only when you want live Bedrock, S3, or DynamoDB. Without them the API still runs, the model path uses the local fallback, and storage stays in memory.

```powershell
backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --reload-dir backend --host 127.0.0.1 --port 8000
```

API docs: `http://127.0.0.1:8000/docs`

Frontend, in another terminal:

```powershell
npm --prefix frontend run dev
```

The frontend expects the API at `http://localhost:8000`. If Next.js starts on port `3001`, that origin is allowed.

Optional AWS setup, region `eu-central-1`, names prefixed with `team11-`:

```powershell
backend\.venv\Scripts\python.exe backend\setup_aws.py
backend\.venv\Scripts\python.exe backend\verify_aws.py
```

Demo files:

- `content/demo_lectures/IN0007_Ch06_Suchstrukturen.pdf`
- `content/demo_lectures/IN0007_Aufgabenblatt_07.pdf`

## Tests

```powershell
backend\.venv\Scripts\python.exe backend\tests\test_architecture.py
backend\.venv\Scripts\python.exe backend\test_core.py
backend\.venv\Scripts\python.exe backend\test_storage.py
backend\.venv\Scripts\python.exe backend\test_content_and_prompts.py
```

`test_storage.py` calls the live lecture PDFs and a running-style HTTP client. Run it after the other two when you want the full upload path.
