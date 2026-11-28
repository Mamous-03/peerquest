"""FastAPI backend for PeerQuest (team11) Escape Desk, Code Verifier, and Dreamer."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
import json
import logging
import os
from pathlib import Path
import re
from typing import Any, Optional
import uuid

from dotenv import dotenv_values
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from backend.bedrock_client import PeerQuestBedrockClient
from backend.schemas import (
    BlindSpotSchema,
    ChaptersResponse,
    DreamHistoryItemSchema,
    DreamRequest,
    DreamResponse,
    DreamerFlawChoiceSchema,
    HealthResponse,
    HintRequest,
    HintResponse,
    HintStepSchema,
    LearnerProfileSummarySchema,
    LearnerProgressResponse,
    LearnerRoadmapResponse,
    LectureMaterialSchema,
    NoteDeleteResponse,
    NoteUploadRequest,
    NoteUploadResponse,
    NotesListResponse,
    PeerChatRequest,
    PeerChatResponse,
    PeerResponseSchema,
    PinRequest,
    PinResponse,
    PresetCaseSchema,
    PrunedLogSchema,
    PublicChapterSchema,
    PushbackOptionSchema,
    PushbackRequest,
    PushbackResponse,
    ResetLearnerResponse,
    RoadmapMissionSchema,
    RoadmapWeekSchema,
    SessionDetailResponse,
    SessionStateSchema,
    SignalItemSchema,
    StartSessionRequest,
    StartSessionResponse,
    StepLogEntry,
    VerifyRequest,
    VerifyResponse,
    WeaknessSignalsSchema,
)
from backend.storage import ENV_PATH, PeerQuestStore, utc_now_iso
from backend.verifier import can_peer_concede, verify_counterexample

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("peerquest.api")

REPO_ROOT = Path(__file__).resolve().parent.parent
CONTENT_PATH = REPO_ROOT / "content" / "chapters.json"


@dataclass
class SessionRecord:
    """In-memory session container for Escape Desk state and audit logs."""

    state: SessionStateSchema
    chapter_id: str
    learner_id: str
    last_breaking_array: Optional[list[int]] = None
    last_breaking_target: Optional[int] = None
    step_logs: list[StepLogEntry] = field(default_factory=list)
    seeded_logs: list[dict[str, Any]] = field(default_factory=list)
    dream_completed: bool = False


def _load_quest_pack(path: Path) -> dict[str, Any]:
    """Load and index chapters and learner profiles from content/chapters.json."""
    with path.open("r", encoding="utf-8") as handle:
        raw = json.load(handle)

    chapters_by_id: dict[str, dict[str, Any]] = {}
    alias_map: dict[str, str] = {}
    for chapter in raw["chapters"]:
        cid = chapter["chapter_id"]
        chapters_by_id[cid] = chapter
        alias_map[cid] = cid
        alias_map[chapter["slug"]] = cid
        for alias in chapter.get("aliases", []):
            alias_map[alias] = cid

    profiles_by_id: dict[str, dict[str, Any]] = {
        profile["learner_id"]: profile for profile in raw["demo_profiles"]
    }

    return {
        "schema_version": raw["schema_version"],
        "course": raw["course"],
        "chapters": raw["chapters"],
        "chapters_by_id": chapters_by_id,
        "alias_map": alias_map,
        "profiles": raw["demo_profiles"],
        "profiles_by_id": profiles_by_id,
    }


QUEST_PACK = _load_quest_pack(CONTENT_PATH)
BEDROCK_CLIENT = PeerQuestBedrockClient()
STORE = PeerQuestStore()
SESSIONS: dict[str, SessionRecord] = {}


def _build_cors_origins() -> list[str]:
    """Build allowed CORS origins from local defaults and optional CORS_ORIGINS."""
    origins = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    raw_candidates: list[str] = [os.environ.get("CORS_ORIGINS", "")]
    if ENV_PATH.exists():
        env_vals = dotenv_values(ENV_PATH)
        raw_candidates.append(env_vals.get("CORS_ORIGINS") or "")
    for raw in raw_candidates:
        for part in raw.split(","):
            origin = part.strip()
            if origin and origin not in origins:
                origins.append(origin)
    return origins


CHAPTER_ROADMAP_META: dict[str, dict[str, Any]] = {
    "chapter_1_binary_search": {
        "week_number": 1,
        "week_title": "Week 1: Search & Loop Bounds",
        "mission_number": 1,
        "flaw_focus": "Loop boundary condition on 1-element intervals",
        "lecture_material": LectureMaterialSchema(
            topic="Binary Search & Closed Intervals",
            summary="Binary search splits a sorted range [left, right] in half on every step.",
            key_rule="Keep while left <= right when [left, right] includes both ends.",
            worked_example="On arr=[5], target=5: left=0, right=0. Only left <= right enters the loop and checks arr[0].",
            common_trap="Using strict left < right skips the last unchecked element.",
        ),
    },
    "chapter_2a_insertion_sort": {
        "week_number": 1,
        "week_title": "Week 1: Search & Loop Bounds",
        "mission_number": 2,
        "flaw_focus": "Index-0 boundary transfer in shifting loops",
        "lecture_material": LectureMaterialSchema(
            topic="Insertion Sort & Index-0 Shifting",
            summary="Insertion sort shifts larger items right until the key reaches its sorted slot.",
            key_rule="Check while j >= 0 and arr[j] > key so index 0 is compared before placing key.",
            worked_example="On arr=[3, 1, 2], key=1 starts at j=0. Only j >= 0 shifts 3 right and places 1 at index 0.",
            common_trap="Using j > 0 leaves arr[0] frozen even when a smaller value arrives.",
        ),
    },
    "chapter_2b_pushback_drill": {
        "week_number": 1,
        "week_title": "Week 1: Search & Loop Bounds",
        "mission_number": 3,
        "flaw_focus": "Early return on duplicates under peer pushback",
        "lecture_material": LectureMaterialSchema(
            topic="First-Occurrence Binary Search & Loop Invariants",
            summary="First-occurrence search records a match and keeps narrowing left for earlier copies.",
            key_rule="Save ans = mid when arr[mid] == target, then move right = mid - 1 to keep searching left.",
            worked_example="On arr=[1, 2, 2, 2, 5], target=2: mid=2 matches, save ans=2, search [0, 1] to find index 1.",
            common_trap="Returning mid immediately misses earlier duplicates to the left.",
        ),
    },
}


def _to_public_chapter(chapter: dict[str, Any]) -> PublicChapterSchema:
    """Convert raw chapter JSON to client-safe schema (omits answer key bug_line)."""
    meta = CHAPTER_ROADMAP_META.get(chapter["chapter_id"], {})
    return PublicChapterSchema(
        chapter_id=chapter["chapter_id"],
        slug=chapter["slug"],
        aliases=list(chapter.get("aliases", [])),
        chapter_number=chapter["chapter_number"],
        title=chapter["title"],
        room_name=chapter["room_name"],
        unlock_condition=chapter["unlock_condition"],
        difficulty=chapter["difficulty"],
        algorithm=chapter["algorithm"],
        requires_target=chapter["requires_target"],
        goal=chapter["goal"],
        alex_intro=chapter["alex_intro"],
        mastery_skill_key=chapter["mastery_skill_key"],
        code_lines=list(chapter["code_lines"]),
        concept_tools=list(chapter["concept_tools"]),
        quick_reasons=dict(chapter["quick_reasons"]),
        presets=[PresetCaseSchema(**item) for item in chapter["presets"]],
        total_hints=len(chapter["hint_ladder"]),
        mission_brief=chapter.get("mission_brief"),
        practical_example=chapter.get("practical_example"),
        week_number=int(meta.get("week_number", 1)),
        week_title=str(meta.get("week_title", "Week 1: Search & Loop Bounds")),
        mission_number=int(meta.get("mission_number", chapter["chapter_number"])),
        lecture_material=meta.get("lecture_material"),
    )


def _to_profile_summary(profile: dict[str, Any]) -> LearnerProfileSummarySchema:
    """Convert raw profile JSON to public learner profile summary."""
    return LearnerProfileSummarySchema(
        learner_id=profile["learner_id"],
        display_name=profile["display_name"],
        role_label=profile["role_label"],
        description=profile["description"],
        recommended_path=profile["recommended_path"],
        initial_mastery=dict(profile["initial_mastery"]),
    )


def _resolve_chapter(chapter_key: str) -> dict[str, Any]:
    """Resolve canonical chapter_id or slug/alias, or raise HTTP 404."""
    canonical = QUEST_PACK["alias_map"].get(chapter_key.strip())
    if canonical is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown chapter '{chapter_key}'. Call GET /chapters for valid IDs.",
        )
    return QUEST_PACK["chapters_by_id"][canonical]


def _resolve_profile(learner_id: str) -> dict[str, Any]:
    """Resolve learner profile or raise HTTP 404."""
    profile = QUEST_PACK["profiles_by_id"].get(learner_id.strip())
    if profile is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown learner_id '{learner_id}'. Valid profiles: student_a, student_b.",
        )
    return profile


def _persist_session(record: SessionRecord) -> None:
    """Persist session snapshot through PeerQuestStore."""
    STORE.save_session(
        {
            "session_id": record.state.session_id,
            "learner_id": record.learner_id,
            "chapter_id": record.chapter_id,
            "state": record.state.model_dump(),
            "last_breaking_array": record.last_breaking_array,
            "last_breaking_target": record.last_breaking_target,
            "seeded_logs": list(record.seeded_logs),
            "dream_completed": record.dream_completed,
            "updated_at_utc": utc_now_iso(),
        }
    )


def _get_or_init_learner_profile(
    profile: dict[str, Any], persist_if_missing: bool = False
) -> dict[str, Any]:
    """Load persisted learner profile or build default values from QUEST_PACK."""
    learner_id = profile["learner_id"]
    stored = STORE.get_learner_profile(learner_id)
    if stored is not None:
        return stored
    fresh = PeerQuestStore.default_learner_profile(
        learner_id, dict(profile["initial_mastery"])
    )
    if persist_if_missing:
        return STORE.save_learner_profile(fresh)
    return fresh


def _get_session_record(session_id: str) -> SessionRecord:
    """Fetch an active session from cache or persisted store, or raise HTTP 404."""
    record = SESSIONS.get(session_id)
    if record is not None:
        return record

    stored = STORE.load_session(session_id)
    if stored is None:
        raise HTTPException(
            status_code=404,
            detail=f"Session '{session_id}' was not found. Start one with POST /session/start.",
        )

    record = SessionRecord(
        state=SessionStateSchema.model_validate(stored["state"]),
        chapter_id=stored["chapter_id"],
        learner_id=stored["learner_id"],
        last_breaking_array=stored.get("last_breaking_array"),
        last_breaking_target=stored.get("last_breaking_target"),
        step_logs=STORE.load_step_logs(session_id),
        seeded_logs=list(stored.get("seeded_logs", [])),
        dream_completed=bool(stored.get("dream_completed", False)),
    )
    SESSIONS[session_id] = record
    return record


def _append_step_log(
    record: SessionRecord,
    event_type: str,
    summary: str,
    guardrail_enforced: bool,
    details: Optional[dict[str, Any]] = None,
) -> StepLogEntry:
    """Record a validated StepLogEntry, persist it, and emit structured JSON telemetry."""
    entry = StepLogEntry(
        log_id=f"log-{len(record.step_logs) + 1:03d}",
        timestamp_utc=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        session_id=record.state.session_id,
        chapter_id=record.chapter_id,
        step_stage=record.state.step_stage,
        event_type=event_type,
        summary=summary[:295],
        guardrail_enforced=guardrail_enforced,
        details=details or {},
    )
    record.step_logs.append(entry)
    STORE.append_step_log(entry)
    logger.info(entry.model_dump_json())
    return entry


def _initial_signals() -> WeaknessSignalsSchema:
    """Create initial neutral telemetry tiles for a new session."""
    return WeaknessSignalsSchema(
        step_detection=SignalItemSchema(
            status="Pending", tone="neutral", note="Pin a code line"
        ),
        root_diagnosis=SignalItemSchema(
            status="Pending", tone="neutral", note="Tag a Concept Tool"
        ),
        verifier_proof=SignalItemSchema(
            status="Pending", tone="neutral", note="Break peer code"
        ),
        pushback_defense=SignalItemSchema(
            status="Pending", tone="neutral", note="Resist peer defense"
        ),
    )


app = FastAPI(
    title="PeerQuest API (team11)",
    description="Deterministic Code Verifier, AI Peer Pushback, and Sleep-Time Dreamer API.",
    version="0.1.0",
    docs_url="/docs",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_build_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/", tags=["System"])
def root_info() -> dict[str, str]:
    """Return basic service pointers for browser checks."""
    return {
        "service": "peerquest-backend",
        "status": "ok",
        "health": "/health",
        "docs": "/docs",
        "chapters": "/chapters",
    }


@app.get("/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    """Return service status, region, verified Nova models, and team11 storage status."""
    return HealthResponse(
        status="ok",
        service="peerquest-backend",
        region=BEDROCK_CLIENT.region,
        primary_model=BEDROCK_CLIENT.primary_model_id,
        fast_model=BEDROCK_CLIENT.fast_model_id,
        dynamodb_table=STORE.dynamodb_table,
        s3_bucket=STORE.s3_bucket,
        bedrock_configured=BEDROCK_CLIENT.configured,
        chapters_loaded=len(QUEST_PACK["chapters"]),
        active_sessions=len(SESSIONS),
        storage_mode=STORE.storage_mode,
        s3_ready=STORE.s3_ready,
        llm_provider=BEDROCK_CLIENT.provider,  # type: ignore[arg-type]
        openrouter_configured=BEDROCK_CLIENT.openrouter_configured,
        openrouter_model=BEDROCK_CLIENT.openrouter_model_id,
    )


@app.get("/chapters", response_model=ChaptersResponse, tags=["Content"])
def list_chapters() -> ChaptersResponse:
    """Return available escape-room chapters and the two demo learner profiles."""
    return ChaptersResponse(
        schema_version=QUEST_PACK["schema_version"],
        course=QUEST_PACK["course"],
        chapters=[_to_public_chapter(ch) for ch in QUEST_PACK["chapters"]],
        demo_profiles=[_to_profile_summary(pr) for pr in QUEST_PACK["profiles"]],
    )


@app.post("/session/start", response_model=StartSessionResponse, tags=["Session"])
def start_session(req: StartSessionRequest) -> StartSessionResponse:
    """Start a Chapter 1 or Chapter 2 Escape Desk session for a learner profile."""
    profile = _resolve_profile(req.learner_id)
    chapter = _resolve_chapter(req.chapter_id)
    learner_profile = _get_or_init_learner_profile(profile, persist_if_missing=True)
    session_id = f"sess-{uuid.uuid4().hex[:10]}"

    state = SessionStateSchema(
        session_id=session_id,
        learner_id=profile["learner_id"],
        chapter_id=chapter["chapter_id"],
        chapter_slug=chapter["slug"],
        step_stage=2,
        conviction_pct=90,
        pinned_line=None,
        pin_verified=False,
        false_positives=0,
        counterexample_broken=False,
        pushback_active=False,
        pushback_action=None,
        code_fixed=False,
        room_unlocked=False,
        flaw_resolved=False,
        hints_revealed=0,
        blind_spots=list(learner_profile.get("active_blind_spots", [])),
        mastery={
            k: int(v)
            for k, v in (
                learner_profile.get("mastery") or profile["initial_mastery"]
            ).items()
        },
        signals=_initial_signals(),
        code_lines=list(chapter["code_lines"]),
    )

    record = SessionRecord(
        state=state,
        chapter_id=chapter["chapter_id"],
        learner_id=profile["learner_id"],
        seeded_logs=list(profile.get("seeded_noisy_logs", [])),
    )
    SESSIONS[session_id] = record
    _persist_session(record)

    step_log = _append_step_log(
        record,
        event_type="SESSION_START",
        summary=f"Started {chapter['title']} for {profile['display_name']}.",
        guardrail_enforced=False,
        details={"chapter_slug": chapter["slug"], "learner_id": profile["learner_id"]},
    )

    return StartSessionResponse(
        session=state,
        chapter=_to_public_chapter(chapter),
        learner=_to_profile_summary(profile),
        alex_message=chapter["alex_intro"],
        step_log=step_log,
    )


@app.get("/session/{session_id}", response_model=SessionDetailResponse, tags=["Session"])
def get_session(session_id: str) -> SessionDetailResponse:
    """Return full session state and structured step logs for a session."""
    record = _get_session_record(session_id)
    chapter = QUEST_PACK["chapters_by_id"][record.chapter_id]
    profile = QUEST_PACK["profiles_by_id"][record.learner_id]
    return SessionDetailResponse(
        session=record.state,
        chapter=_to_public_chapter(chapter),
        learner=_to_profile_summary(profile),
        step_logs=list(record.step_logs),
    )


@app.post("/session/pin", response_model=PinResponse, tags=["Gameplay"])
def submit_pin(req: PinRequest) -> PinResponse:
    """Drop a Red Pin on a code line with a Concept Tool tag and reason."""
    record = _get_session_record(req.session_id)
    state = record.state
    chapter = QUEST_PACK["chapters_by_id"][record.chapter_id]

    if state.code_fixed:
        raise HTTPException(
            status_code=409,
            detail="Chapter flaw is already resolved and fixed.",
        )

    total_lines = len(chapter["code_lines"])
    if req.line_number > total_lines:
        raise HTTPException(
            status_code=422,
            detail=f"line_number must be between 1 and {total_lines}.",
        )

    reason_clean = req.reason.strip()
    if not reason_clean:
        raise HTTPException(
            status_code=422,
            detail="reason must contain a non-empty explanation.",
        )

    state.pinned_line = req.line_number
    pin_correct = req.line_number == chapter["bug_line"]

    if not pin_correct:
        state.false_positives += 1
        state.conviction_pct = 90
        diagnosis_quality = "wrong_line"
        concept_tool_matched = False
        state.signals.step_detection = SignalItemSchema(
            status=f"False Positive ({state.false_positives})",
            tone="danger",
            note=f"Pinned valid line {req.line_number}",
        )
        peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_pin_reaction(
            chapter_title=chapter["title"],
            line_number=req.line_number,
            pin_correct=False,
            diagnosis_quality=diagnosis_quality,
            concept_tool=req.concept_tool,
            reason=reason_clean,
            conviction_pct=90,
            demo_mode=req.demo_mode,
        )
        # Guardrail: Alex cannot concede on an unverified wrong line.
        peer_response = peer_response.model_copy(
            update={"conceded": False, "conviction_pct": 90, "stance": "confident"}
        )
        step_log = _append_step_log(
            record,
            event_type="FALSE_POSITIVE_PIN",
            summary=f"Pinned valid line {req.line_number} with tag '{req.concept_tool}'.",
            guardrail_enforced=True,
            details={"line_number": req.line_number, "false_positives": state.false_positives},
        )
        _persist_session(record)
        profile_raw = QUEST_PACK["profiles_by_id"][record.learner_id]
        learner_profile = _get_or_init_learner_profile(profile_raw, persist_if_missing=True)
        learner_profile["total_false_positives"] = (
            int(learner_profile.get("total_false_positives", 0)) + 1
        )
        STORE.save_learner_profile(learner_profile)
    else:
        state.pin_verified = True
        state.step_stage = max(state.step_stage, 3)
        state.conviction_pct = 80

        concept_tool_matched = (
            req.concept_tool.strip().lower() == chapter["bug_concept_tool"].strip().lower()
        )
        lowered_reason = reason_clean.lower()
        keyword_hit = any(
            kw.lower() in lowered_reason for kw in chapter.get("diagnosis_keywords", [])
        )
        diagnosis_quality = (
            "sharp"
            if concept_tool_matched and len(reason_clean) >= 15 and keyword_hit
            else "vague"
        )

        state.signals.step_detection = SignalItemSchema(
            status="Accurate",
            tone="success",
            note=f"Pinned line {req.line_number}",
        )
        state.signals.root_diagnosis = SignalItemSchema(
            status="Sharp" if diagnosis_quality == "sharp" else "Vague",
            tone="success" if diagnosis_quality == "sharp" else "warn",
            note=(
                req.concept_tool
                if diagnosis_quality == "sharp"
                else f"Needs sharper boundary proof ({req.concept_tool})"
            ),
        )
        peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_pin_reaction(
            chapter_title=chapter["title"],
            line_number=req.line_number,
            pin_correct=True,
            diagnosis_quality=diagnosis_quality,
            concept_tool=req.concept_tool,
            reason=reason_clean,
            conviction_pct=80,
            demo_mode=req.demo_mode,
        )
        # Guardrail: Alex demands a deterministic counterexample before lowering conviction further.
        peer_response = peer_response.model_copy(
            update={"conceded": False, "conviction_pct": 80, "stance": "skeptical"}
        )
        step_log = _append_step_log(
            record,
            event_type="PIN_ACCEPTED",
            summary=(
                f"Flagged line {req.line_number} ({diagnosis_quality} diagnosis). "
                "Verifier counterexample required."
            ),
            guardrail_enforced=True,
            details={
                "line_number": req.line_number,
                "diagnosis_quality": diagnosis_quality,
                "concept_tool_matched": concept_tool_matched,
            },
        )
        _persist_session(record)

    return PinResponse(
        session=state,
        pin_correct=pin_correct,
        diagnosis_quality=diagnosis_quality,
        concept_tool_matched=concept_tool_matched,
        peer_response=peer_response,
        ai_source=ai_source,  # type: ignore[arg-type]
        model_id=model_id,
        step_log=step_log,
    )


@app.post("/session/verify", response_model=VerifyResponse, tags=["Gameplay"])
def run_verifier(req: VerifyRequest) -> VerifyResponse:
    """Execute a student counterexample in the deterministic Python Code Verifier."""
    record = _get_session_record(req.session_id)
    state = record.state
    chapter = QUEST_PACK["chapters_by_id"][record.chapter_id]

    if not state.pin_verified:
        raise HTTPException(
            status_code=409,
            detail="Pin the flawed line with POST /session/pin before running the Code Verifier.",
        )

    verifier_result = verify_counterexample(
        algorithm=chapter["algorithm"],
        arr=req.array,
        target=req.target,
        run_fixed_version=state.code_fixed,
    )
    concede_allowed = can_peer_concede(verifier_result)
    excuse_quote = chapter["pushback_defense"]["excuse_quote"]

    if not verifier_result.valid_input:
        peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_verifier_reaction(
            chapter_title=chapter["title"],
            bug_line=chapter["bug_line"],
            verifier_result=verifier_result,
            excuse_quote=excuse_quote,
            conviction_pct=state.conviction_pct,
            demo_mode=req.demo_mode,
        )
        step_log = _append_step_log(
            record,
            event_type="VERIFIER_INPUT_ERROR",
            summary=verifier_result.error or "Invalid verifier input.",
            guardrail_enforced=True,
            details={"array": req.array, "target": req.target},
        )
        _persist_session(record)
        return VerifyResponse(
            session=state,
            verifier_result=verifier_result,
            guardrail_blocked_concession=True,
            pushback_triggered=False,
            pushback_excuse=None,
            pushback_options=[],
            peer_response=peer_response,
            ai_source=ai_source,  # type: ignore[arg-type]
            model_id=model_id,
            step_log=step_log,
        )

    if state.code_fixed:
        peer_response = PeerResponseSchema(
            message=(
                f"Re-ran your test on the fixed v2 code: output {verifier_result.actual_text} "
                f"matches expected {verifier_result.expected_text}."
            ),
            stance="convinced",
            conviction_pct=0,
            conceded=True,
            guardrail_note="Fixed v2 re-verification passed.",
            follow_up_prompt="Run POST /session/dream to synthesize your next chapter.",
        )
        step_log = _append_step_log(
            record,
            event_type="VERIFIER_RECHECK_V2",
            summary=f"Fixed v2 passed on array={req.array} -> {verifier_result.actual_text}.",
            guardrail_enforced=True,
            details={"actual": verifier_result.actual_text},
        )
        _persist_session(record)
        return VerifyResponse(
            session=state,
            verifier_result=verifier_result,
            guardrail_blocked_concession=False,
            pushback_triggered=False,
            pushback_excuse=None,
            pushback_options=[],
            peer_response=peer_response,
            ai_source="demo_fallback",
            model_id="deterministic-recheck",
            step_log=step_log,
        )

    if not concede_allowed:
        state.conviction_pct = max(state.conviction_pct, 80)
        state.signals.verifier_proof = SignalItemSchema(
            status="Budget Exceeded" if verifier_result.budget_exceeded else "Not Broken",
            tone="warn",
            note=(
                f"Step budget ({verifier_result.step_budget}) exceeded"
                if verifier_result.budget_exceeded
                else f"Passed buggy code ({verifier_result.actual_text})"
            ),
        )
        peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_verifier_reaction(
            chapter_title=chapter["title"],
            bug_line=chapter["bug_line"],
            verifier_result=verifier_result,
            excuse_quote=excuse_quote,
            conviction_pct=state.conviction_pct,
            demo_mode=req.demo_mode,
        )
        # Code Guardrail: Alex CANNOT concede when the test passes buggy code.
        peer_response = peer_response.model_copy(
            update={
                "conceded": False,
                "conviction_pct": state.conviction_pct,
                "stance": "confident",
            }
        )
        step_log = _append_step_log(
            record,
            event_type="VERIFIER_PASS_GUARDRAIL_BLOCKED",
            summary=(
                f"Input {req.array} passed buggy code ({verifier_result.actual_text}). "
                "Code Guardrail blocked peer concession."
            ),
            guardrail_enforced=True,
            details={
                "array": req.array,
                "target": req.target,
                "actual": verifier_result.actual_text,
                "expected": verifier_result.expected_text,
            },
        )
        _persist_session(record)
        return VerifyResponse(
            session=state,
            verifier_result=verifier_result,
            guardrail_blocked_concession=True,
            pushback_triggered=False,
            pushback_excuse=None,
            pushback_options=[],
            peer_response=peer_response,
            ai_source=ai_source,  # type: ignore[arg-type]
            model_id=model_id,
            step_log=step_log,
        )

    # Counterexample confirmed the bug -> drop conviction and trigger 1 adversarial pushback excuse.
    state.counterexample_broken = True
    state.pushback_active = True
    state.step_stage = max(state.step_stage, 4)
    state.conviction_pct = 45
    record.last_breaking_array = list(req.array)
    record.last_breaking_target = req.target
    state.signals.verifier_proof = SignalItemSchema(
        status="Bug Proven",
        tone="success",
        note=f"Got {verifier_result.actual_text}, expected {verifier_result.expected_text}",
    )

    pushback_options = [
        PushbackOptionSchema(**option)
        for option in chapter["pushback_defense"]["options"]
    ]
    peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_verifier_reaction(
        chapter_title=chapter["title"],
        bug_line=chapter["bug_line"],
        verifier_result=verifier_result,
        excuse_quote=excuse_quote,
        conviction_pct=45,
        demo_mode=req.demo_mode,
    )
    peer_response = peer_response.model_copy(
        update={"conceded": False, "conviction_pct": 45, "stance": "defensive"}
    )
    step_log = _append_step_log(
        record,
        event_type="VERIFIER_BUG_CONFIRMED",
        summary=(
            f"Counterexample {req.array} broke buggy code "
            f"({verifier_result.actual_text} vs {verifier_result.expected_text}). Pushback triggered."
        ),
        guardrail_enforced=True,
        details={
            "array": req.array,
            "target": req.target,
            "actual": verifier_result.actual_text,
            "expected": verifier_result.expected_text,
        },
    )
    _persist_session(record)
    return VerifyResponse(
        session=state,
        verifier_result=verifier_result,
        guardrail_blocked_concession=False,
        pushback_triggered=True,
        pushback_excuse=excuse_quote,
        pushback_options=pushback_options,
        peer_response=peer_response,
        ai_source=ai_source,  # type: ignore[arg-type]
        model_id=model_id,
        step_log=step_log,
    )


@app.post("/session/pushback", response_model=PushbackResponse, tags=["Gameplay"])
def resolve_pushback(req: PushbackRequest) -> PushbackResponse:
    """Resolve Step 4 AI peer pushback via Path A (hold_firm) or Path B (fold_to_peer)."""
    record = _get_session_record(req.session_id)
    state = record.state
    chapter = QUEST_PACK["chapters_by_id"][record.chapter_id]

    if not state.counterexample_broken:
        raise HTTPException(
            status_code=409,
            detail="Confirm a failing counterexample with POST /session/verify before answering pushback.",
        )

    state.pushback_action = req.action
    state.step_stage = 5
    blind_spot_logged: Optional[str] = None
    recheck_result = None

    if req.action == "hold_firm":
        state.conviction_pct = 0
        state.code_fixed = True
        state.room_unlocked = True
        state.flaw_resolved = True
        state.pushback_active = False
        state.code_lines[chapter["bug_line"] - 1] = chapter["fixed_line_text"]
        state.blind_spots = [
            spot
            for spot in state.blind_spots
            if spot not in ("sycophancy", "weak_termination_proof")
        ]
        state.signals.pushback_defense = SignalItemSchema(
            status="Held Firm",
            tone="success",
            note="Proved invariant and termination",
        )

        skill_key = chapter["mastery_skill_key"]
        state.mastery[skill_key] = min(98, state.mastery.get(skill_key, 50) + 28)
        state.mastery["Loop Termination Proofs"] = min(
            98, state.mastery.get("Loop Termination Proofs", 40) + 24
        )
        state.mastery["Pushback Resistance"] = min(
            98, state.mastery.get("Pushback Resistance", 45) + 32
        )

        if record.last_breaking_array is not None:
            recheck_result = verify_counterexample(
                algorithm=chapter["algorithm"],
                arr=record.last_breaking_array,
                target=record.last_breaking_target,
                run_fixed_version=True,
            )

        peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_pushback_reaction(
            chapter_title=chapter["title"],
            bug_line=chapter["bug_line"],
            action=req.action,
            student_response=req.student_response,
            conviction_pct=0,
            demo_mode=req.demo_mode,
        )
        peer_response = peer_response.model_copy(
            update={"conceded": True, "conviction_pct": 0, "stance": "convinced"}
        )
        step_log = _append_step_log(
            record,
            event_type="PATH_A_HOLD_FIRM",
            summary="Student held firm with proof. Conviction 0%, room unlocked, flaw fixed to v2.",
            guardrail_enforced=True,
            details={"room_unlocked": True, "flaw_resolved": True},
        )
    elif req.action == "fold_to_peer":
        state.conviction_pct = 75
        state.code_fixed = False
        state.room_unlocked = False
        state.flaw_resolved = False
        blind_spot_logged = "sycophancy"
        if "sycophancy" not in state.blind_spots:
            state.blind_spots.append("sycophancy")
        state.signals.pushback_defense = SignalItemSchema(
            status="Folded (Trap)",
            tone="danger",
            note="Sycophancy blind spot logged",
        )
        state.mastery["Pushback Resistance"] = max(
            10, state.mastery.get("Pushback Resistance", 35) - 14
        )

        peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_pushback_reaction(
            chapter_title=chapter["title"],
            bug_line=chapter["bug_line"],
            action=req.action,
            student_response=req.student_response,
            conviction_pct=75,
            demo_mode=req.demo_mode,
        )
        peer_response = peer_response.model_copy(
            update={"conceded": False, "conviction_pct": 75, "stance": "reinforced_bug"}
        )
        step_log = _append_step_log(
            record,
            event_type="PATH_B_SYCOPHANCY_LOGGED",
            summary="Student folded to Alex's false excuse. Logged 'sycophancy' blind spot.",
            guardrail_enforced=True,
            details={"blind_spot": "sycophancy", "room_unlocked": False},
        )
    else:
        state.conviction_pct = 55
        state.code_fixed = False
        state.room_unlocked = False
        state.flaw_resolved = False
        blind_spot_logged = "weak_termination_proof"
        if "weak_termination_proof" not in state.blind_spots:
            state.blind_spots.append("weak_termination_proof")
        state.signals.pushback_defense = SignalItemSchema(
            status="Shaky Guess",
            tone="warn",
            note="Missing termination/invariant reason",
        )

        peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_pushback_reaction(
            chapter_title=chapter["title"],
            bug_line=chapter["bug_line"],
            action=req.action,
            student_response=req.student_response,
            conviction_pct=55,
            demo_mode=req.demo_mode,
        )
        peer_response = peer_response.model_copy(
            update={"conceded": False, "conviction_pct": 55, "stance": "defensive"}
        )
        step_log = _append_step_log(
            record,
            event_type="PATH_B_SURFACE_GUESS",
            summary="Student asserted fix without explaining termination proof.",
            guardrail_enforced=True,
            details={"blind_spot": "weak_termination_proof", "room_unlocked": False},
        )

    _persist_session(record)
    profile_raw = QUEST_PACK["profiles_by_id"][record.learner_id]
    learner_profile = _get_or_init_learner_profile(profile_raw, persist_if_missing=True)
    learner_profile["mastery"] = dict(state.mastery)
    learner_profile["active_blind_spots"] = list(state.blind_spots)
    outcomes = dict(learner_profile.get("pushback_outcomes") or {})
    for outcome_key in ("hold_firm", "fold_to_peer", "surface_guess"):
        outcomes.setdefault(outcome_key, 0)
    outcomes[req.action] = int(outcomes.get(req.action, 0)) + 1
    learner_profile["pushback_outcomes"] = outcomes
    if req.action == "hold_firm" and state.flaw_resolved:
        completed = list(learner_profile.get("completed_chapters", []))
        if record.chapter_id not in completed:
            completed.append(record.chapter_id)
        learner_profile["completed_chapters"] = completed
    STORE.save_learner_profile(learner_profile)

    return PushbackResponse(
        session=state,
        action=req.action,
        room_unlocked=state.room_unlocked,
        flaw_resolved=state.flaw_resolved,
        blind_spot_logged=blind_spot_logged,
        recheck_result=recheck_result,
        peer_response=peer_response,
        ai_source=ai_source,  # type: ignore[arg-type]
        model_id=model_id,
        step_log=step_log,
    )


@app.post("/session/hint", response_model=HintResponse, tags=["Gameplay"])
def reveal_next_hint(req: HintRequest) -> HintResponse:
    """Return the next step of the 3-step Hint Ladder (narrow lines -> failing test -> concept card)."""
    record = _get_session_record(req.session_id)
    state = record.state
    chapter = QUEST_PACK["chapters_by_id"][record.chapter_id]

    hints = [HintStepSchema(**item) for item in chapter["hint_ladder"]]
    prev_hints = state.hints_revealed
    if state.hints_revealed < len(hints):
        state.hints_revealed += 1

    current_hint = hints[state.hints_revealed - 1]
    revealed_hints = hints[: state.hints_revealed]
    hints_remaining = len(hints) - state.hints_revealed

    step_log = _append_step_log(
        record,
        event_type="HINT_REVEALED",
        summary=f"Revealed Hint {current_hint.step}/3 ({current_hint.kind}): {current_hint.title}.",
        guardrail_enforced=False,
        details={"hint_step": current_hint.step, "hint_kind": current_hint.kind},
    )
    _persist_session(record)
    if state.hints_revealed > prev_hints:
        profile_raw = QUEST_PACK["profiles_by_id"][record.learner_id]
        learner_profile = _get_or_init_learner_profile(profile_raw, persist_if_missing=True)
        learner_profile["total_hints_used"] = (
            int(learner_profile.get("total_hints_used", 0)) + 1
        )
        STORE.save_learner_profile(learner_profile)

    return HintResponse(
        session=state,
        hint=current_hint,
        revealed_hints=revealed_hints,
        hints_remaining=hints_remaining,
        step_log=step_log,
    )


@app.post("/session/dream", response_model=DreamResponse, tags=["Dreamer"])
def run_dream_consolidation(req: DreamRequest) -> DreamResponse:
    """Run 4-stage offline Dreamer consolidation and dynamically unlock Chapter 2."""
    record = _get_session_record(req.session_id)
    state = record.state
    current_chapter = QUEST_PACK["chapters_by_id"][record.chapter_id]
    profile = QUEST_PACK["profiles_by_id"][record.learner_id]

    pruned_logs = [
        PrunedLogSchema(
            log_id=item["log_id"],
            original_text=item["text"],
            reason_pruned=item.get("reason_stale") or "Stale trace pruned during Dreamer Stage 3.",
        )
        for item in record.seeded_logs
        if item.get("is_stale")
    ]

    retained_events = [
        item["text"] for item in record.seeded_logs if not item.get("is_stale")
    ] + [f"[{entry.event_type}] {entry.summary}" for entry in record.step_logs]

    raw_log_count = len(record.seeded_logs) + len(record.step_logs)
    pruned_log_count = len(pruned_logs)
    retained_log_count = len(retained_events)

    if state.pushback_action == "hold_firm" and state.flaw_resolved:
        outcome_branch = "path_a_mastery"
        unlocked_chapter_id = "chapter_2a_insertion_sort"
        recommended_focus = (
            "Transfer boundary discipline to index-0 shifting in Insertion Sort Gate."
        )
        active_blind_spots = [
            BlindSpotSchema(
                code="resolved_boundary_mastery",
                label="Boundary & Pushback Mastery Verified",
                severity="resolved",
                evidence=(
                    f"Proved flaw in {current_chapter['room_name']} and held firm during "
                    "adversarial pushback."
                ),
            )
        ]
    elif state.pushback_action == "fold_to_peer" or "sycophancy" in state.blind_spots:
        outcome_branch = "path_b_sycophancy"
        unlocked_chapter_id = "chapter_2b_pushback_drill"
        recommended_focus = (
            "Defend loop invariants against confident peer excuses without folding."
        )
        active_blind_spots = [
            BlindSpotSchema(
                code="sycophancy",
                label="Sycophancy Under Peer Pushback",
                severity="high",
                evidence=(
                    "Student proved the bug with a deterministic counterexample yet folded "
                    "to Alex's flawed excuse."
                ),
            )
        ]
    else:
        outcome_branch = "path_b_reinforcement"
        unlocked_chapter_id = "chapter_2b_pushback_drill"
        recommended_focus = (
            "Practice connecting counterexamples to explicit loop invariant proofs."
        )
        active_blind_spots = [
            BlindSpotSchema(
                code="weak_termination_proof",
                label="Incomplete Termination / Invariant Defense",
                severity="medium",
                evidence=(
                    "Session ended before holding firm with a complete invariant or "
                    "termination explanation."
                ),
            )
        ]

    unlocked_chapter_raw = QUEST_PACK["chapters_by_id"][unlocked_chapter_id]
    blueprint, ai_source, model_id = BEDROCK_CLIENT.generate_dream_blueprint(
        learner_name=profile["display_name"],
        current_chapter_title=current_chapter["title"],
        outcome_branch=outcome_branch,
        unlocked_chapter_id=unlocked_chapter_raw["chapter_id"],
        unlocked_chapter_slug=unlocked_chapter_raw["slug"],
        next_chapter_title=unlocked_chapter_raw["title"],
        pruned_logs=pruned_logs,
        retained_events=retained_events,
        active_blind_spots=active_blind_spots,
        recommended_focus=recommended_focus,
        demo_mode=req.demo_mode,
    )

    # Guardrail: Enforce deterministic routing and pruned log integrity on Dreamer output.
    blueprint = blueprint.model_copy(
        update={
            "outcome_branch": outcome_branch,
            "unlocked_chapter_id": unlocked_chapter_raw["chapter_id"],
            "unlocked_chapter_slug": unlocked_chapter_raw["slug"],
            "next_chapter_title": unlocked_chapter_raw["title"],
            "pruned_logs": pruned_logs,
            "active_blind_spots": active_blind_spots,
        }
    )

    step_log = _append_step_log(
        record,
        event_type="DREAM_CONSOLIDATED",
        summary=(
            f"Dreamer ({outcome_branch}) pruned {pruned_log_count} stale logs and "
            f"unlocked {unlocked_chapter_raw['title']}."
        ),
        guardrail_enforced=True,
        details={
            "outcome_branch": outcome_branch,
            "unlocked_chapter_id": unlocked_chapter_raw["chapter_id"],
            "pruned_log_count": pruned_log_count,
        },
    )

    if outcome_branch == "path_a_mastery":
        state.blind_spots = [
            spot
            for spot in state.blind_spots
            if spot not in ("sycophancy", "weak_termination_proof")
        ]
    elif outcome_branch == "path_b_sycophancy":
        if "sycophancy" not in state.blind_spots:
            state.blind_spots.append("sycophancy")
    else:
        if "weak_termination_proof" not in state.blind_spots:
            state.blind_spots.append("weak_termination_proof")

    learner_profile = _get_or_init_learner_profile(profile, persist_if_missing=True)
    learner_profile["mastery"] = dict(state.mastery)
    learner_profile["active_blind_spots"] = list(state.blind_spots)
    unlocked = list(
        learner_profile.get("unlocked_chapters") or ["chapter_1_binary_search"]
    )
    if blueprint.unlocked_chapter_id not in unlocked:
        unlocked.append(blueprint.unlocked_chapter_id)
    learner_profile["unlocked_chapters"] = unlocked

    completed = list(learner_profile.get("completed_chapters", []))
    if state.flaw_resolved and record.chapter_id not in completed:
        completed.append(record.chapter_id)
    learner_profile["completed_chapters"] = completed

    if not record.dream_completed:
        learner_profile["sessions_completed"] = (
            int(learner_profile.get("sessions_completed", 0)) + 1
        )
        record.dream_completed = True

    STORE.save_learner_profile(learner_profile)
    STORE.save_dream_history(
        DreamHistoryItemSchema(
            dream_id=f"dream-{uuid.uuid4().hex[:10]}",
            timestamp_utc=utc_now_iso(include_microseconds=True),
            session_id=state.session_id,
            learner_id=record.learner_id,
            chapter_id=record.chapter_id,
            chapter_slug=state.chapter_slug,
            raw_log_count=raw_log_count,
            pruned_log_count=pruned_log_count,
            retained_log_count=retained_log_count,
            ai_source=ai_source,  # type: ignore[arg-type]
            model_id=model_id,
            blueprint=blueprint,
        )
    )
    _persist_session(record)

    return DreamResponse(
        session=state,
        raw_log_count=raw_log_count,
        pruned_log_count=pruned_log_count,
        retained_log_count=retained_log_count,
        blueprint=blueprint,
        unlocked_chapter=_to_public_chapter(unlocked_chapter_raw),
        ai_source=ai_source,  # type: ignore[arg-type]
        model_id=model_id,
        step_log=step_log,
    )


@app.get(
    "/learner/{learner_id}/progress",
    response_model=LearnerProgressResponse,
    tags=["Learner"],
)
def get_learner_progress(learner_id: str) -> LearnerProgressResponse:
    """Return cross-session Performance Monitor metrics, mastery delta, and Dreamer history."""
    profile = _resolve_profile(learner_id)
    learner_profile = _get_or_init_learner_profile(profile, persist_if_missing=False)
    initial_mastery = {k: int(v) for k, v in profile["initial_mastery"].items()}
    current_mastery = {
        k: int(v)
        for k, v in (learner_profile.get("mastery") or initial_mastery).items()
    }
    mastery_delta = {
        skill: current_mastery.get(skill, initial_val) - initial_val
        for skill, initial_val in initial_mastery.items()
    }
    outcomes = {
        str(k): int(v)
        for k, v in (
            learner_profile.get("pushback_outcomes")
            or {"hold_firm": 0, "fold_to_peer": 0, "surface_guess": 0}
        ).items()
    }
    recent_dreams = STORE.list_dream_history(profile["learner_id"], limit=10)

    return LearnerProgressResponse(
        learner=_to_profile_summary(profile),
        storage_mode=STORE.storage_mode,
        current_mastery=current_mastery,
        initial_mastery=initial_mastery,
        mastery_delta=mastery_delta,
        unlocked_chapters=list(
            learner_profile.get("unlocked_chapters") or ["chapter_1_binary_search"]
        ),
        completed_chapters=list(learner_profile.get("completed_chapters") or []),
        active_blind_spots=list(learner_profile.get("active_blind_spots") or []),
        sessions_completed=int(learner_profile.get("sessions_completed", 0)),
        total_false_positives=int(learner_profile.get("total_false_positives", 0)),
        total_hints_used=int(learner_profile.get("total_hints_used", 0)),
        pushback_outcomes=outcomes,
        recent_dreams=recent_dreams,
        updated_at_utc=str(learner_profile.get("updated_at_utc") or utc_now_iso()),
    )


@app.post(
    "/learner/{learner_id}/reset",
    response_model=ResetLearnerResponse,
    tags=["Learner"],
)
def reset_learner_progress(learner_id: str) -> ResetLearnerResponse:
    """Restore a demo learner back to clean initial mastery, chapters, and empty Dream history."""
    profile = _resolve_profile(learner_id)
    canonical_id = profile["learner_id"]

    cached_ids = [
        sid for sid, rec in SESSIONS.items() if rec.learner_id == canonical_id
    ]
    for sid in cached_ids:
        SESSIONS.pop(sid, None)

    fresh_profile, cleared_dreams, cleared_mem = STORE.reset_learner_profile(
        canonical_id, dict(profile["initial_mastery"])
    )
    cleared_sessions = max(len(cached_ids), cleared_mem)

    return ResetLearnerResponse(
        learner_id=canonical_id,
        reset_applied=True,
        storage_mode=STORE.storage_mode,
        cleared_dreams=cleared_dreams,
        cleared_sessions=cleared_sessions,
        current_mastery={k: int(v) for k, v in fresh_profile["mastery"].items()},
        unlocked_chapters=list(fresh_profile["unlocked_chapters"]),
        completed_chapters=list(fresh_profile["completed_chapters"]),
        active_blind_spots=list(fresh_profile["active_blind_spots"]),
        updated_at_utc=str(fresh_profile["updated_at_utc"]),
    )


@app.post("/notes/upload", response_model=NoteUploadResponse, tags=["Notes"])
def upload_lecture_note(req: NoteUploadRequest) -> NoteUploadResponse:
    """Upload a pasted GAD lecture note to S3 (or in-memory fallback)."""
    profile = _resolve_profile(req.learner_id)
    clean_title = req.title.strip()
    clean_content = req.content.strip()
    clean_topic = req.topic.strip() if req.topic else None
    if clean_topic == "":
        clean_topic = None

    if len(clean_title) < 2:
        raise HTTPException(
            status_code=422,
            detail="title must contain at least 2 non-whitespace characters.",
        )
    if len(clean_content) < 5:
        raise HTTPException(
            status_code=422,
            detail="content must contain at least 5 non-whitespace characters.",
        )

    return STORE.save_lecture_note(
        learner_id=profile["learner_id"],
        title=clean_title,
        content=clean_content,
        topic=clean_topic,
    )


@app.get("/notes/{learner_id}", response_model=NotesListResponse, tags=["Notes"])
def list_learner_notes(learner_id: str) -> NotesListResponse:
    """List saved GAD lecture notes for a learner from S3 (or in-memory fallback)."""
    profile = _resolve_profile(learner_id)
    canonical_id = profile["learner_id"]
    notes = STORE.list_lecture_notes(canonical_id)
    return NotesListResponse(
        learner_id=canonical_id,
        storage_backend="s3" if STORE.s3_ready else "memory",
        s3_bucket=STORE.s3_bucket,
        total_notes=len(notes),
        notes=notes,
    )


@app.delete(
    "/notes/{learner_id}/{note_id}",
    response_model=NoteDeleteResponse,
    tags=["Notes"],
)
def delete_learner_note(learner_id: str, note_id: str) -> NoteDeleteResponse:
    """Delete a saved GAD lecture note from S3 (or in-memory fallback)."""
    profile = _resolve_profile(learner_id)
    clean_note_id = note_id.strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", clean_note_id):
        raise HTTPException(
            status_code=422,
            detail="note_id must contain 1 to 80 alphanumeric, hyphen, or underscore characters.",
        )
    canonical_id = profile["learner_id"]
    deleted = STORE.delete_lecture_note(canonical_id, clean_note_id)
    return NoteDeleteResponse(
        learner_id=canonical_id,
        note_id=clean_note_id,
        deleted=deleted,
        storage_backend="s3" if STORE.s3_ready else "memory",
    )


@app.post("/session/chat", response_model=PeerChatResponse, tags=["Gameplay"])
def chat_with_peer(req: PeerChatRequest) -> PeerChatResponse:
    """Discuss the current mission code with AI peer Alex under strict guardrails."""
    record = _get_session_record(req.session_id)
    state = record.state
    chapter = QUEST_PACK["chapters_by_id"][record.chapter_id]

    clean_msg = req.student_message.strip()
    if len(clean_msg) < 2:
        raise HTTPException(
            status_code=422,
            detail="student_message must contain at least 2 non-whitespace characters.",
        )

    peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_peer_chat(
        chapter_title=chapter["title"],
        code_lines=list(state.code_lines),
        student_message=clean_msg,
        conviction_pct=state.conviction_pct,
        counterexample_broken=state.counterexample_broken,
        flaw_resolved=state.flaw_resolved,
        demo_mode=req.demo_mode,
    )

    step_log = _append_step_log(
        record,
        event_type="PEER_CHAT",
        summary=f"Discussed mission with Alex: {clean_msg[:120]}",
        guardrail_enforced=True,
        details={"student_message": clean_msg[:200], "conceded": peer_response.conceded},
    )
    _persist_session(record)

    return PeerChatResponse(
        session=state,
        peer_response=peer_response,
        ai_source=ai_source,  # type: ignore[arg-type]
        model_id=model_id,
        step_log=step_log,
    )


@app.get(
    "/learner/{learner_id}/roadmap",
    response_model=LearnerRoadmapResponse,
    tags=["Learner"],
)
def get_learner_roadmap(learner_id: str) -> LearnerRoadmapResponse:
    """Return weeks (Screen 1), mission lock states (Screen 2), and Dreamer flaw choice (Screen 5)."""
    profile = _resolve_profile(learner_id)
    canonical_id = profile["learner_id"]
    learner_profile = _get_or_init_learner_profile(profile, persist_if_missing=False)

    unlocked_set = set(
        learner_profile.get("unlocked_chapters") or ["chapter_1_binary_search"]
    )
    completed_set = set(learner_profile.get("completed_chapters") or [])
    active_blind_spots = list(learner_profile.get("active_blind_spots") or [])
    pushback_outcomes = dict(learner_profile.get("pushback_outcomes") or {})
    total_false_positives = int(learner_profile.get("total_false_positives", 0))
    recent_dreams = STORE.list_dream_history(canonical_id, limit=5)

    ordered_chapters = sorted(
        QUEST_PACK["chapters"],
        key=lambda ch: int(
            CHAPTER_ROADMAP_META.get(ch["chapter_id"], {}).get(
                "mission_number", ch["chapter_number"]
            )
        ),
    )
    week1_missions: list[RoadmapMissionSchema] = []
    for ch in ordered_chapters:
        cid = ch["chapter_id"]
        meta = CHAPTER_ROADMAP_META.get(cid, {})
        if cid in completed_set:
            mission_status = "completed"
        elif cid in unlocked_set:
            mission_status = "unlocked"
        else:
            mission_status = "locked"
        week1_missions.append(
            RoadmapMissionSchema(
                chapter_id=cid,
                slug=ch["slug"],
                mission_number=int(meta.get("mission_number", ch["chapter_number"])),
                title=ch["title"],
                room_name=ch["room_name"],
                difficulty=ch["difficulty"],
                status=mission_status,  # type: ignore[arg-type]
                locked=mission_status == "locked",
                unlock_condition=ch["unlock_condition"],
                mission_brief=ch.get("mission_brief"),
                practical_example=ch.get("practical_example"),
                flaw_focus=str(meta.get("flaw_focus", ch["mastery_skill_key"])),
            )
        )

    completed_count = sum(1 for item in week1_missions if item.status == "completed")
    total_missions = max(1, len(week1_missions))
    completion_pct = round((completed_count / total_missions) * 100)
    week1_status = (
        "completed" if completed_count == len(week1_missions) else "unlocked"
    )

    weeks = [
        RoadmapWeekSchema(
            week_number=1,
            title="Week 1: Search & Loop Bounds",
            subtitle=f"{len(week1_missions)} interactive missions with Alex",
            status=week1_status,  # type: ignore[arg-type]
            locked=False,
            coming_soon=False,
            missions=week1_missions,
        ),
        RoadmapWeekSchema(
            week_number=2,
            title="Week 2: Sorting & Invariants",
            subtitle="Coming soon",
            status="locked",
            locked=True,
            coming_soon=True,
            missions=[],
        ),
        RoadmapWeekSchema(
            week_number=3,
            title="Week 3: Trees & Recursion",
            subtitle="Coming soon",
            status="locked",
            locked=True,
            coming_soon=True,
            missions=[],
        ),
    ]

    if recent_dreams:
        latest_bp = recent_dreams[0].blueprint
        next_cid = latest_bp.unlocked_chapter_id
        next_meta = CHAPTER_ROADMAP_META.get(next_cid, {})
        mistakes: list[str] = [
            f"Active blind spot: {spot}" for spot in active_blind_spots
        ]
        mistakes.extend(item.original_text for item in latest_bp.pruned_logs[:2])
        if total_false_positives > 0:
            mistakes.append(f"{total_false_positives} false-positive line pins logged")
        if int(pushback_outcomes.get("fold_to_peer", 0)) > 0:
            mistakes.append("Folded under AI peer pushback")
        if int(pushback_outcomes.get("surface_guess", 0)) > 0:
            mistakes.append("Gave surface guess without termination proof")
        if not mistakes:
            mistakes.append("Previous mission completed with verified counterexample proof")

        dreamer_flaw_choice = DreamerFlawChoiceSchema(
            next_chapter_id=next_cid,
            next_chapter_slug=latest_bp.unlocked_chapter_slug,
            next_chapter_title=latest_bp.next_chapter_title,
            chosen_flaw_focus=str(
                next_meta.get("flaw_focus", "Algorithm boundary check")
            ),
            reason=latest_bp.rationale[:400],
            based_on_mistakes=mistakes[:5],
            source="dreamer_history",
        )
    else:
        ch1 = QUEST_PACK["chapters_by_id"]["chapter_1_binary_search"]
        ch1_meta = CHAPTER_ROADMAP_META["chapter_1_binary_search"]
        seed_mistakes = [
            item["text"] for item in profile.get("seeded_noisy_logs", [])[:2]
        ]
        if not seed_mistakes:
            seed_mistakes = ["New learner profile: no completed missions yet"]
        dreamer_flaw_choice = DreamerFlawChoiceSchema(
            next_chapter_id=ch1["chapter_id"],
            next_chapter_slug=ch1["slug"],
            next_chapter_title=ch1["title"],
            chosen_flaw_focus=str(ch1_meta["flaw_focus"]),
            reason=(
                f"Starter flaw selected for {profile['display_name']} before first Dreamer run."
            ),
            based_on_mistakes=seed_mistakes,
            source="initial_profile",
        )

    return LearnerRoadmapResponse(
        course=QUEST_PACK["course"],
        learner=_to_profile_summary(profile),
        storage_mode=STORE.storage_mode,
        completed_count=completed_count,
        total_missions=total_missions,
        completion_pct=completion_pct,
        weeks=weeks,
        dreamer_flaw_choice=dreamer_flaw_choice,
        updated_at_utc=str(learner_profile.get("updated_at_utc") or utc_now_iso()),
    )
