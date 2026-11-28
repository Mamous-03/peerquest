# PeerQuest Frontend (`/frontend`)

Next.js 15 App Router dashboard for **PeerQuest · Escape the Glitch Vault**, connected live to the FastAPI, Python Code Verifier, PDF parser, Amazon Bedrock Nova, OpenRouter failover, DynamoDB, and S3 backend.

## Prerequisites

1. Start the FastAPI backend on `http://localhost:8000` (from the repository root):
   ```powershell
   backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
   ```
2. Install and start the frontend on `http://localhost:3000`:
   ```powershell
   npm --prefix frontend install
   npm --prefix frontend run dev
   ```
   Optional: run `.\run_demo.ps1` from the repository root to launch both windows together.

## Environment Variable

Set `NEXT_PUBLIC_API_BASE_URL` if the backend runs on another host or port (defaults to `http://localhost:8000`).

## Main Routes

| Route | Feature |
| --- | --- |
| `/` | Cosmic `Your Learning Journey`, Glitch Hound escape bar, week cards, Alex companion, Dreamer preview, and PDF/TXT slide upload (`POST /chapters/generate`) |
| `/quest` | 3-card sci-fi `MISSIONS` spotlight carousel for Doors 1–4 across Week 1 and uploaded weeks |
| `/play` | Interactive Mission 1 (`POST /mission/trace`), Mission 2 (`POST /mission/patch`), and Mission 3 Concept Teach (`POST /mission/teach`) |
| `/desk/[slug]` | Live Mission 4 Boss Desk (`POST /session/start`, clickable code lines, Red Pin, Python Code Verifier, Adversarial Pushback, and 4-stage Dreamer Nova Pro consolidation) |
| `/peer` | Live AI Peer Alex workspace (`POST /session/chat` on Nova Lite) |
| `/challenges` | Direct launchers into all Boss rooms including uploaded `bst_locate` chapters |
| `/progress` | Persisted DynamoDB mastery deltas, blind spots, Dreamer history, and S3 lecture notes CRUD |
| `/achievements` | Live achievement badges derived from persisted missions and S3 notes |
