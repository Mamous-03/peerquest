# Backend (`/backend`)

Mohamed owns `/backend`. Pingping maintains model prompts, verifier edge cases, and content tests.

This folder holds the `Python` and `FastAPI` service, deterministic Python mission graders, PDF/TXT upload parser, three-tier AI client, and AWS storage adapters.

## Components

- `main.py`: `FastAPI` service, 4-mission state machine, `monster_distance` tracker, `POST /mission/trace`, `POST /mission/patch`, `POST /mission/teach`, `POST /chapters/generate`, Mission 4 Dreamer Boss (`POST /session/*`), and note routes.
- `schemas.py`: `Pydantic v2` request, response, puzzle, storyline, and strict structured-output schemas.
- `verifier.py`: Non-AI Python graders for Mission 1 (`Trace Lock`), Mission 2 (`Bridge Patch`), Mission 3 (`Teach Alex` concept rubric), and Mission 4 (`Code Verifier` guardrail), plus TUM `IN0007` external BST `locate(k)`.
- `parser.py`: Non-AI `.pdf` (`pypdf`), `.txt`, and `.md` slide and exercise parser with German LaTeX umlaut cleanup, topic detection, and code extraction.
- `bedrock_client.py`: Three-tier model client (`Amazon Bedrock` Nova -> `OpenRouter` `openai/gpt-4o-mini` backup -> `demo_fallback`) for Alex concept/debug replies, Dreamer Boss selection, and chapter storylines.
- `storage.py`: Single-table `Amazon DynamoDB` and `Amazon S3` store (`PeerQuestStore`) with automatic in-memory fallback.
- `setup_aws.py` and `verify_aws.py`: Idempotent `team11` resource setup and live AWS check scripts.

Wait-free Demo Lecture Files (`content/demo_lectures`):
- `content/demo_lectures/IN0007_Ch06_Suchstrukturen.pdf` (104-page TUM IN0007 Ch. 6 slides)
- `content/demo_lectures/IN0007_Aufgabenblatt_07.pdf` (13-page TUM IN0007 Exercise Sheet 7)

## AWS Rules (`team11`)

- Build all AWS resources in `eu-central-1` only.
- Prefix all global resources (`S3` buckets, `IAM` roles, `IAM` policies, `CloudFront` resources) and `DynamoDB` tables with `team11-`.
- Use `eu.` inference profiles only for `Amazon Bedrock` calls.
- Never commit `.env` or any secret key to Git.

## Setup and Run

1. Copy `backend/.env.example` to `backend/.env`.
2. Paste your `AWS_ACCESS_KEY_ID` value and `AWS_SECRET_ACCESS_KEY` value into `backend/.env`.
3. Paste your `OPENROUTER_API_KEY` value into `backend/.env` if you want the live `OpenRouter` backup active.
4. Create the `DynamoDB` table and `S3` bucket if absent:
   ```powershell
   backend\.venv\Scripts\python.exe backend\setup_aws.py
   ```
5. Verify AWS credentials and `Amazon Bedrock` models:
   ```powershell
   backend\.venv\Scripts\python.exe backend\verify_aws.py
   ```
6. Start the local API server on port `8000`:
   ```powershell
   backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
   ```

## Automated Tests

Run all three test suites from the repository root:

```powershell
backend\.venv\Scripts\python.exe backend\test_core.py
backend\.venv\Scripts\python.exe backend\test_storage.py
backend\.venv\Scripts\python.exe backend\test_content_and_prompts.py
```
