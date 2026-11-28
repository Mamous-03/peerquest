# Frontend

Next.js demo for the PeerQuest escape desk. Alex's lines, chapters, hints, and dream results come from JSON in `data/`. This build does not call Bedrock or the FastAPI service.

## Run

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:3000

## Pages

| Route | What it shows |
| --- | --- |
| `/` | The week-5 problem, the five-step loop, and who the night is for |
| `/tonight` | Exam scenario and the choice between Maya and Jonas |
| `/missions` | Vault, gate, and drill |
| `/desk/[slug]` | Pin, proof bench, and Alex's pushback |
| `/dream` | The four-stage pause that opens the next room |
| `/mastery` | Learning parameters, blind spots, and the night log |
| `/review` | Confidence, subject-style feedback, and a reflection |

## A path through the demo

1. Tonight → study as Maya.
2. Missions → Binary Search Vault.
3. Pin line 3, choose Boundary / Termination, and fill a precise reason.
4. Run `2, 4, 6, 8` with target `6`. Alex does not agree.
5. Run `5` with target `5`. The draft breaks.
6. Choose the reply that explains why the loop still stops.
7. Dream cycle → Insertion Sort Gate.

Choosing the reply that simply agrees opens the Targeted Pushback Drill instead.

`Clearer English` shortens Alex. `Slide words` maps lecture German to plain English. Progress stays in `localStorage` under `peerquest-demo-v1`.
