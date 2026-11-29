"""Runtime configuration. Secrets stay in backend/.env and are never hardcoded."""

from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
ENV_PATH = BACKEND_DIR / ".env"
CONTENT_PATH = REPO_ROOT / "content" / "chapters.json"

ALLOWED_REGION = "eu-central-1"
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_PDF_PAGES = 120

# Structured generation, including PDF chapter storylines, stays deterministic.
LLM_TEMPERATURE = 0.0

MISSION_ORDER = (
    "mission_1_trace",
    "mission_2_patch",
    "mission_3_teach_alex",
    "mission_4_dreamer_boss",
)

# Door unlocks only after the previous mission is completed.
NEXT_MISSION = {
    "mission_1_trace": "mission_2_patch",
    "mission_2_patch": "mission_3_teach_alex",
    "mission_3_teach_alex": "mission_4_dreamer_boss",
}
