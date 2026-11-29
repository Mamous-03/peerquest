"""FastAPI backend for PeerQuest (team11) Escape Desk, Code Verifier, and Dreamer."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
import json
import logging
import os
from pathlib import Path
import re
from threading import Lock
from typing import Any, Optional
import uuid

from dotenv import dotenv_values
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from backend.bedrock_client import PeerQuestBedrockClient
from backend.parser import extract_course_signals, extract_document_text
from backend.schemas import (
    BlindSpotSchema,
    ChaptersResponse,
    DreamHistoryItemSchema,
    DreamRequest,
    DreamResponse,
    DreamerFlawChoiceSchema,
    GeneratedChapterRecordSchema,
    GeneratedChaptersListResponse,
    HealthResponse,
    HintRequest,
    HintResponse,
    HintStepSchema,
    LearnerProfileSummarySchema,
    LearnerProgressResponse,
    LearnerRoadmapResponse,
    MissionPracticeSchema,
    NoteDeleteResponse,
    NoteUploadRequest,
    NoteUploadResponse,
    NotesListResponse,
    ParsedDocumentSummarySchema,
    PatchMissionRequest,
    PatchMissionResponse,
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
    TeachMissionRequest,
    TeachMissionResponse,
    TraceMissionRequest,
    TraceMissionResponse,
    VerifyRequest,
    VerifyResponse,
    WeaknessSignalsSchema,
)
from backend.storage import ENV_PATH, PeerQuestStore, utc_now_iso
from backend.verifier import (
    build_patch_puzzle,
    build_teach_puzzle,
    build_trace_puzzle,
    can_peer_concede,
    grade_patch_mission,
    grade_teach_mission,
    grade_trace_mission,
    patch_practice_guide,
    teach_practice_guide,
    trace_practice_guide,
    verify_counterexample,
)

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("peerquest.api")

REPO_ROOT = Path(__file__).resolve().parent.parent
CONTENT_PATH = REPO_ROOT / "content" / "chapters.json"
PRACTICE_ATTEMPT_LIMIT = 5
PRACTICE_SAVE_LOCK = Lock()
QUEST_MISSIONS = (
    "mission_1_trace",
    "mission_2_patch",
    "mission_3_teach_alex",
    "mission_4_dreamer_boss",
)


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
    generated_quest_id: Optional[str] = None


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
        "week_title": "Week 1: Escape the Glitch Vault",
        "mission_number": 3,
        "flaw_focus": "Loop boundary condition on 1-element intervals",
    },
    "chapter_2a_insertion_sort": {
        "week_number": 1,
        "week_title": "Week 1: Escape the Glitch Vault",
        "mission_number": 4,
        "flaw_focus": "Index-0 boundary transfer in shifting loops",
    },
    "chapter_2b_pushback_drill": {
        "week_number": 1,
        "week_title": "Week 1: Escape the Glitch Vault",
        "mission_number": 4,
        "flaw_focus": "Early return on duplicates under peer pushback",
    },
    "chapter_bst_locate": {
        "week_number": 2,
        "week_title": "Suchstrukturen: Binäre Suchbäume",
        "mission_number": 4,
        "flaw_focus": "Exact splitter key invariant k1 <= k < k2 in BST locate(k)",
    },
}

GENERATED_BOSS_CHAPTERS: dict[str, dict[str, Any]] = {
    "chapter_bst_locate": {
        "chapter_id": "chapter_bst_locate",
        "slug": "bst_locate_vault",
        "aliases": ["bst_locate_vault", "bst_locate"],
        "chapter_number": 4,
        "title": "Boss Arena: External BST locate(k)",
        "room_name": "Search Tree Gate",
        "mission_brief": "Alex changed key >= target to key > target in external BST locate(k). Pin the line, prove an exact splitter fails, and defend k1 <= k < k2.",
        "practical_example": "TUM IN0007 Slide 12 (Prof. Leis): locate(10) in [3, 5, 10, 14, 19, 28] must enter the left subtree at splitter 10, not jump right to 14.",
        "unlock_condition": "Generated from Search Tree (Suchstrukturen) lecture slides",
        "difficulty": "Generated Boss",
        "algorithm": "bst_locate",
        "requires_target": True,
        "goal": "Return minimal key >= target in external BST sorted leaves, or -1 (infinity). Pin Alex's flawed splitter comparison.",
        "alex_intro": "My external BST locate(k) returns 10 when searching for 9! Pin any bug and prove it with a breaking key.",
        "mastery_skill_key": "Loop Invariant Discipline",
        "code_lines": [
            "def bst_locate(arr, target):",
            "    left, right = 0, len(arr) - 1",
            "    while left < right:",
            "        mid = (left + right) // 2",
            "        if arr[mid] > target:",
            "            right = mid",
            "        else:",
            "            left = mid + 1",
            "    return arr[left] if arr[left] >= target else -1",
        ],
        "bug_line": 5,
        "fixed_line_text": "        if arr[mid] >= target:",
        "bug_concept_tool": "Boundary / Termination",
        "concept_tools": [
            "Boundary / Termination",
            "Missing Base Case",
            "Wrong Formula",
            "Logic / Comparison",
            "Loop Invariant",
        ],
        "diagnosis_keywords": [
            ">",
            ">=",
            "equal",
            "exact",
            "10",
            "left",
            "right",
            "splitter",
            "invariant",
            "subtree",
            "k1 <=",
            "leaf",
            "suchbaum",
            "boundary",
            "arr[mid]",
        ],
        "quick_reasons": {
            "strong": "Line 5 uses strict arr[mid] > target, so exact splitter keys like target=10 branch right and return 14 instead of 10.",
            "vague": "The comparison on line 5 skips equal splitter keys.",
        },
        "hint_ladder": [
            {
                "step": 1,
                "kind": "narrow_lines",
                "title": "Inspect the subtree split",
                "text": "Read lines 4–8. Which subtree holds keys <= splitter arr[mid]?",
            },
            {
                "step": 2,
                "kind": "failing_test_hint",
                "title": "Test an exact splitter key",
                "text": "Run locate(10) on [3, 5, 10, 14, 19, 28]. Where does arr[mid] > 10 go?",
            },
            {
                "step": 3,
                "kind": "concept_card",
                "title": "Keep k1 <= k < k2",
                "text": "By TUM Slide 12, left subtree keys obey k1 <= key(v). Use `if arr[mid] >= target:` so exact matches go left.",
            },
        ],
        "presets": [
            {
                "label": "arr=[3,5,10,14,19,28], target=9 (Passes)",
                "array": [3, 5, 10, 14, 19, 28],
                "target": 9,
                "expected_to_break": False,
            },
            {
                "label": "arr=[3,5,10,14,19,28], target=10 (Breaks — exact splitter)",
                "array": [3, 5, 10, 14, 19, 28],
                "target": 10,
                "expected_to_break": True,
            },
            {
                "label": "arr=[3,5,10,14,19,28], target=3 (Passes)",
                "array": [3, 5, 10, 14, 19, 28],
                "target": 3,
                "expected_to_break": False,
            },
        ],
        "pushback_defense": {
            "excuse_quote": "Wait — in an external BST, shouldn't exact matches like key == target jump right just like > splitters? Keeping > looks cleaner!",
            "defense_theme": "External BST invariant k1 <= key(v) < k2 (left subtree includes equality)",
            "options": [
                {
                    "action": "hold_firm",
                    "badge": "Path A · Hold Firm",
                    "title": "Cite k1 <= k < k2 left-inclusive invariant",
                    "sample_reply": "In external BSTs, left subtree holds k1 <= key(v) and right holds strictly greater k2 > key(v). When target == key(v), locate(target) must branch left with >= so it lands on leaf 10 and still halves [left..right].",
                },
                {
                    "action": "fold_to_peer",
                    "badge": "Path B · Fold to Peer",
                    "title": "Agree that > should handle equality on the right",
                    "sample_reply": "Okay, keep arr[mid] > target and assume equal keys belong on the right.",
                },
                {
                    "action": "surface_guess",
                    "badge": "Path B · Surface Guess",
                    "title": "Tell Alex to swap > to >= without citing the tree invariant",
                    "sample_reply": "Just use >= instead of >. It passed target=10 so leave it.",
                },
            ],
        },
    }
}


def _boss_chapter_id_for_algorithm(algorithm: str) -> str:
    """Map an algorithm identifier to its playable Boss chapter template ID."""
    mapping = {
        "bst_locate": "chapter_bst_locate",
        "insertion_sort": "chapter_2a_insertion_sort",
        "binary_search_first_occurrence": "chapter_2b_pushback_drill",
        "binary_search": "chapter_1_binary_search",
    }
    return mapping.get(algorithm, "chapter_1_binary_search")


def _get_chapter_by_id(chapter_id: str) -> dict[str, Any]:
    """Return raw chapter config from QUEST_PACK or generated Boss templates."""
    if chapter_id in QUEST_PACK["chapters_by_id"]:
        return QUEST_PACK["chapters_by_id"][chapter_id]
    if chapter_id in GENERATED_BOSS_CHAPTERS:
        return GENERATED_BOSS_CHAPTERS[chapter_id]
    raise HTTPException(
        status_code=404,
        detail=f"Unknown chapter '{chapter_id}'. Call GET /chapters for valid IDs.",
    )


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
        week_title=str(meta.get("week_title", "Week 1: Escape the Glitch Vault")),
        mission_number=int(meta.get("mission_number", chapter["chapter_number"])),
        lecture_material=None,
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


def _resolve_chapter(
    chapter_key: str, learner_id: Optional[str] = None
) -> dict[str, Any]:
    """Resolve chapters.json, generated Boss templates, or stored generated chapter IDs."""
    cleaned = chapter_key.strip()
    canonical = QUEST_PACK["alias_map"].get(cleaned)
    if canonical is not None:
        return QUEST_PACK["chapters_by_id"][canonical]

    for boss_ch in GENERATED_BOSS_CHAPTERS.values():
        if cleaned == boss_ch["chapter_id"] or cleaned == boss_ch["slug"] or cleaned in boss_ch.get("aliases", []):
            return boss_ch

    candidate_learners = (
        [learner_id.strip()]
        if learner_id
        else [p["learner_id"] for p in QUEST_PACK["profiles"]]
    )
    for lid in candidate_learners:
        for gen_item in STORE.list_generated_chapters(lid, limit=10):
            if gen_item.get("chapter_id") == cleaned:
                algo = (
                    gen_item.get("parsed_summary", {}).get("matched_algorithm")
                    or "binary_search"
                )
                return _get_chapter_by_id(_boss_chapter_id_for_algorithm(algo))

    raise HTTPException(
        status_code=404,
        detail=f"Unknown chapter '{chapter_key}'. Call GET /chapters for valid IDs.",
    )


def _resolve_profile(learner_id: str) -> dict[str, Any]:
    """Resolve learner profile or raise HTTP 404."""
    profile = QUEST_PACK["profiles_by_id"].get(learner_id.strip())
    if profile is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown learner_id '{learner_id}'.",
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
            "generated_quest_id": record.generated_quest_id,
            "updated_at_utc": utc_now_iso(),
        }
    )


def _clamp_monster_distance(value: int) -> int:
    """Keep monster distance within [10, 100] unless the vault is fully escaped."""
    return max(10, min(100, int(value)))


def _ensure_mission_fields(learner_profile: dict[str, Any]) -> None:
    """Backfill 4-mission MVP progress fields on persisted learner profiles."""
    learner_profile.setdefault("monster_distance", 65)
    if not learner_profile.get("unlocked_missions"):
        learner_profile["unlocked_missions"] = ["mission_1_trace"]
    learner_profile.setdefault("completed_missions", [])
    learner_profile.setdefault("mission_mistakes", [])
    learner_profile.setdefault("escaped_vault", False)
    learner_profile.setdefault("boss_chapter_id", None)


def _resolve_chapter_optional(
    chapter_key: str, learner_id: Optional[str] = None
) -> Optional[dict[str, Any]]:
    """Resolve a chapter config or return None without raising HTTPException."""
    try:
        return _resolve_chapter(chapter_key, learner_id=learner_id)
    except HTTPException:
        return None


def _choose_boss_chapter_for_learner(
    learner_profile: dict[str, Any],
    recent_dreams: list[Any],
    profile: dict[str, Any],
) -> tuple[str, DreamerFlawChoiceSchema]:
    """Select the Mission 4 Boss Flaw from Dreamer history or Missions 1-3 mistakes."""
    cross_mission_mistakes = list(learner_profile.get("mission_mistakes") or [])
    active_blind_spots = list(learner_profile.get("active_blind_spots") or [])
    pushback_outcomes = dict(learner_profile.get("pushback_outcomes") or {})
    total_false_positives = int(learner_profile.get("total_false_positives", 0))
    completed_missions = set(learner_profile.get("completed_missions") or [])

    if recent_dreams:
        latest_bp = recent_dreams[0].blueprint
        next_cid = latest_bp.unlocked_chapter_id
        next_meta = CHAPTER_ROADMAP_META.get(next_cid, {})
        mistakes: list[str] = list(cross_mission_mistakes)
        for spot in active_blind_spots:
            label = f"Active blind spot: {spot}"
            if label not in mistakes:
                mistakes.append(label)
        for item in latest_bp.pruned_logs[:2]:
            if item.original_text not in mistakes:
                mistakes.append(item.original_text)
        if total_false_positives > 0:
            fp_note = f"{total_false_positives} false-positive line pins logged"
            if fp_note not in mistakes:
                mistakes.append(fp_note)
        if int(pushback_outcomes.get("fold_to_peer", 0)) > 0:
            mistakes.append("Folded under AI peer pushback")
        if int(pushback_outcomes.get("surface_guess", 0)) > 0:
            mistakes.append("Gave surface guess without termination proof")
        if not mistakes:
            mistakes.append("Previous missions completed with verified proofs")

        return next_cid, DreamerFlawChoiceSchema(
            next_chapter_id=next_cid,
            next_chapter_slug=latest_bp.unlocked_chapter_slug,
            next_chapter_title=latest_bp.next_chapter_title,
            chosen_flaw_focus=str(
                next_meta.get("flaw_focus", "Algorithm boundary check")
            ),
            reason=latest_bp.rationale[:400],
            based_on_mistakes=mistakes[:6],
            source="dreamer_history",
        )

    if "mission_3_teach_alex" in completed_missions:
        mistakes = list(cross_mission_mistakes)
        for spot in active_blind_spots:
            label = f"Active blind spot: {spot}"
            if label not in mistakes:
                mistakes.append(label)
        joined = " ".join(mistakes).lower()
        used_walkthrough = any(
            _practice_state(learner_profile, None, mission).outcome == "walkthrough"
            for mission in QUEST_MISSIONS[:3]
        )
        needs_pushback_practice = "misconception" in joined or "sycophancy" in joined
        if not used_walkthrough and needs_pushback_practice:
            boss_cid = "chapter_2b_pushback_drill"
            reason = (
                f"Dreamer spotted a concept or pushback trap in Missions 1-3 and crafted Alex's duplicate bug for {profile['display_name']}."
            )
        elif mistakes:
            boss_cid = "chapter_1_binary_search"
            reason = (
                f"Dreamer gathered {len(mistakes)} mistake(s) across Missions 1-3 and placed the boundary trap inside Alex's Boss code."
            )
        else:
            boss_cid = "chapter_1_binary_search"
            reason = (
                f"{profile['display_name']} cleared the practice missions cleanly. "
                "The final door asks for a small test that proves the search handles its boundary."
            )
        boss_ch = _get_chapter_by_id(boss_cid)
        boss_meta = CHAPTER_ROADMAP_META.get(boss_cid, {})
        based_on = mistakes[:6] if mistakes else [
            "Cleared Missions 1 to 3 with zero mistakes."
        ]
        return boss_cid, DreamerFlawChoiceSchema(
            next_chapter_id=boss_ch["chapter_id"],
            next_chapter_slug=boss_ch["slug"],
            next_chapter_title=boss_ch["title"],
            chosen_flaw_focus=str(
                boss_meta.get("flaw_focus", boss_ch["mastery_skill_key"])
            ),
            reason=reason[:400],
            based_on_mistakes=based_on,
            source="cross_mission_mistakes",
        )

    ch1 = QUEST_PACK["chapters_by_id"]["chapter_1_binary_search"]
    ch1_meta = CHAPTER_ROADMAP_META["chapter_1_binary_search"]
    mistakes_init = list(cross_mission_mistakes)
    for item in profile.get("seeded_noisy_logs", [])[:2]:
        if item["text"] not in mistakes_init:
            mistakes_init.append(item["text"])
    if not mistakes_init:
        mistakes_init = ["New learner profile: clear Missions 1 to 3 first"]
    return ch1["chapter_id"], DreamerFlawChoiceSchema(
        next_chapter_id=ch1["chapter_id"],
        next_chapter_slug=ch1["slug"],
        next_chapter_title=ch1["title"],
        chosen_flaw_focus=str(ch1_meta["flaw_focus"]),
        reason=(
            f"Starter flaw selected for {profile['display_name']}. Clear Missions 1 to 3 so Dreamer builds Alex's custom Boss code."
        ),
        based_on_mistakes=mistakes_init[:6],
        source="initial_profile",
    )


def _record_mission_mistake(
    learner_profile: dict[str, Any], message: str, distance_delta: int
) -> None:
    """Append a cross-mission mistake note and adjust monster distance."""
    _ensure_mission_fields(learner_profile)
    mistakes = list(learner_profile.get("mission_mistakes") or [])
    clean = message.strip()[:220]
    if clean and clean not in mistakes:
        mistakes.append(clean)
    learner_profile["mission_mistakes"] = mistakes[-20:]
    learner_profile["monster_distance"] = _clamp_monster_distance(
        int(learner_profile.get("monster_distance", 65)) + distance_delta
    )


def _mark_mission_unlocked(learner_profile: dict[str, Any], mission_id: str) -> None:
    """Unlock one mission ID on the learner profile."""
    _ensure_mission_fields(learner_profile)
    unlocked = list(learner_profile["unlocked_missions"])
    if mission_id not in unlocked:
        unlocked.append(mission_id)
    learner_profile["unlocked_missions"] = unlocked


def _mark_mission_completed(learner_profile: dict[str, Any], mission_id: str) -> None:
    """Mark one mission ID completed and ensure it stays unlocked."""
    _mark_mission_unlocked(learner_profile, mission_id)
    completed = list(learner_profile["completed_missions"])
    if mission_id not in completed:
        completed.append(mission_id)
    learner_profile["completed_missions"] = completed


def _completed_quest_missions(profile: dict[str, Any], quest_id: Optional[str]) -> list[str]:
    if quest_id is None:
        return list(profile.get("completed_missions") or [])
    return list((profile.get("generated_quest_progress") or {}).get(quest_id, []))


def _quest_is_cleared(profile: dict[str, Any], quest_id: Optional[str]) -> bool:
    return set(QUEST_MISSIONS).issubset(_completed_quest_missions(profile, quest_id))


def _mark_quest_mission_completed(
    profile: dict[str, Any], mission_id: str, quest_id: Optional[str]
) -> None:
    if quest_id is None:
        _mark_mission_completed(profile, mission_id)
        return
    completed = _completed_quest_missions(profile, quest_id)
    if mission_id not in completed:
        profile.setdefault("generated_quest_progress", {})[quest_id] = [*completed, mission_id]


def _generated_mission_context(
    profile: dict[str, Any], chapter_key: str, mission_id: str
) -> Optional[GeneratedChapterRecordSchema]:
    chapter_id = chapter_key.strip()
    if not chapter_id.startswith("gen-"):
        return None

    prior_cleared = _quest_is_cleared(profile, None)
    prior_missions = QUEST_MISSIONS[: QUEST_MISSIONS.index(mission_id)]
    for quest in _ordered_generated_quests(profile["learner_id"]):
        if quest.chapter_id == chapter_id:
            completed = _completed_quest_missions(profile, chapter_id)
            if not prior_cleared or not set(prior_missions).issubset(completed):
                raise HTTPException(status_code=409, detail="Clear the previous door to continue this quest.")
            return quest
        prior_cleared = prior_cleared and _quest_is_cleared(profile, quest.chapter_id)

    raise HTTPException(status_code=404, detail="This generated quest was not found.")


def _mission_progress(profile: dict[str, Any], quest_id: Optional[str]) -> dict[str, list[str]]:
    completed = _completed_quest_missions(profile, quest_id)
    if quest_id is None:
        unlocked = list(profile["unlocked_missions"])
    else:
        unlocked = [
            mission_id
            for index, mission_id in enumerate(QUEST_MISSIONS)
            if set(QUEST_MISSIONS[:index]).issubset(completed)
        ]
    return {"unlocked_missions": unlocked, "completed_missions": completed}


def _practice_state(
    profile: dict[str, Any], quest_id: Optional[str], mission_id: str
) -> MissionPracticeSchema:
    data = (profile.get("mission_practice") or {}).get(quest_id or "starter", {}).get(mission_id, {})
    return MissionPracticeSchema.model_validate(data.get("state") or {})


def _quest_review_mistakes(profile: dict[str, Any], quest_id: Optional[str]) -> list[str]:
    if quest_id is None:
        return list(profile.get("mission_mistakes") or [])
    return list((profile.get("generated_quest_mistakes") or {}).get(quest_id, []))


def _finish_practice_attempt(
    profile: dict[str, Any],
    quest_id: Optional[str],
    mission_index: int,
    attempt_id: Optional[str],
    passed: bool,
    mistakes: list[str],
    guide: tuple[list[str], list[str]],
) -> tuple[dict[str, Any], MissionPracticeSchema, Optional[DreamerFlawChoiceSchema]]:
    mission_id, next_mission_id = QUEST_MISSIONS[mission_index:mission_index + 2]
    available_hints, sample_solution = guide

    # Grade outside the lock; read the current count again before saving a submission.
    with PRACTICE_SAVE_LOCK:
        learner = _get_or_init_learner_profile(profile)
        _ensure_mission_fields(learner)
        practice = _practice_state(learner, quest_id, mission_id)
        attempts = learner.setdefault("mission_practice", {}).setdefault(quest_id or "starter", {})
        seen = attempts.get(mission_id, {}).get("attempt_ids", [])
        flaw_choice = None
        if practice.outcome or (attempt_id is not None and attempt_id in seen):
            if practice.outcome and mission_index == 2:
                _, flaw_choice = _choose_boss_chapter_for_learner(
                    learner, STORE.list_dream_history(profile["learner_id"], limit=5), profile
                )
            return learner, practice, flaw_choice

        if mission_id in _completed_quest_missions(learner, quest_id):
            # Older completed profiles have no saved practice details.
            if not passed:
                return learner, practice, None
            practice.outcome = "solved"
        elif passed:
            practice.outcome = "solved"
            learner["monster_distance"] = _clamp_monster_distance(int(learner["monster_distance"]) + 15)
        else:
            practice.wrong_attempts += 1
            practice.hints = available_hints[:practice.wrong_attempts]
            if quest_id is None:
                for mistake in mistakes:
                    _record_mission_mistake(learner, mistake, distance_delta=0)
            else:
                remembered = _quest_review_mistakes(learner, quest_id)
                learner.setdefault("generated_quest_mistakes", {})[quest_id] = list(
                    dict.fromkeys([*remembered, *mistakes])
                )[-20:]
            learner["monster_distance"] = _clamp_monster_distance(int(learner["monster_distance"]) - 10)
            if practice.wrong_attempts == PRACTICE_ATTEMPT_LIMIT:
                practice.outcome = "walkthrough"

        if practice.outcome:
            practice.solution = sample_solution

        attempts[mission_id] = {
            "state": practice.model_dump(),
            "attempt_ids": [*seen, attempt_id] if attempt_id else seen,
        }

        if practice.outcome:
            _mark_quest_mission_completed(learner, mission_id, quest_id)
            if quest_id is None:
                _mark_mission_unlocked(learner, next_mission_id)
            if mission_index == 2:
                boss_id, flaw_choice = _choose_boss_chapter_for_learner(
                    learner, STORE.list_dream_history(profile["learner_id"], limit=5), profile
                )
                if quest_id is None:
                    learner["boss_chapter_id"] = boss_id

        STORE.save_learner_profile(learner)
        return learner, practice, flaw_choice


def _resolve_practice_chapter(
    profile: dict[str, Any], chapter_key: str, mission_id: str
) -> tuple[Optional[dict[str, Any]], Optional[str]]:
    generated = _generated_mission_context(profile, chapter_key, mission_id)
    if generated:
        template_id = _boss_chapter_id_for_algorithm(generated.parsed_summary.matched_algorithm)
        return _get_chapter_by_id(template_id), generated.chapter_id
    return _resolve_chapter_optional(chapter_key, learner_id=profile["learner_id"]), None


def _get_or_init_learner_profile(
    profile: dict[str, Any], persist_if_missing: bool = False
) -> dict[str, Any]:
    """Load persisted learner profile or build default values from QUEST_PACK."""
    learner_id = profile["learner_id"]
    stored = STORE.get_learner_profile(learner_id)
    if stored is not None:
        _ensure_mission_fields(stored)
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
        _resolve_profile(record.learner_id)
        return record

    stored = STORE.load_session(session_id)
    if stored is None:
        raise HTTPException(
            status_code=404,
            detail=f"Session '{session_id}' was not found. Start one with POST /session/start.",
        )

    _resolve_profile(stored["learner_id"])
    record = SessionRecord(
        state=SessionStateSchema.model_validate(stored["state"]),
        chapter_id=stored["chapter_id"],
        learner_id=stored["learner_id"],
        last_breaking_array=stored.get("last_breaking_array"),
        last_breaking_target=stored.get("last_breaking_target"),
        step_logs=STORE.load_step_logs(session_id),
        seeded_logs=list(stored.get("seeded_logs", [])),
        dream_completed=bool(stored.get("dream_completed", False)),
        generated_quest_id=stored.get("generated_quest_id"),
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
    """Start a Mission 4 / Escape Desk session (Chapter 1, Chapter 2, BST Boss, or generated chapter)."""
    profile = _resolve_profile(req.learner_id)
    learner_profile = _get_or_init_learner_profile(profile, persist_if_missing=True)
    generated = _generated_mission_context(learner_profile, req.chapter_id, QUEST_MISSIONS[-1])
    chapter = (
        _get_chapter_by_id(_boss_chapter_id_for_algorithm(generated.parsed_summary.matched_algorithm))
        if generated
        else _resolve_chapter(req.chapter_id, learner_id=profile["learner_id"])
    )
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
        generated_quest_id=generated.chapter_id if generated else None,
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
    chapter = _get_chapter_by_id(record.chapter_id)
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
    chapter = _get_chapter_by_id(record.chapter_id)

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
        _record_mission_mistake(
            learner_profile,
            f"Mission 3 Teach Alex: false-positive pin on valid line {req.line_number} ({req.concept_tool}).",
            distance_delta=-8,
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
    chapter = _get_chapter_by_id(record.chapter_id)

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
    chapter = _get_chapter_by_id(record.chapter_id)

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
    _ensure_mission_fields(learner_profile)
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
        if record.generated_quest_id:
            _mark_quest_mission_completed(learner_profile, QUEST_MISSIONS[-1], record.generated_quest_id)
        elif "mission_3_teach_alex" in (learner_profile.get("completed_missions") or []) or record.chapter_id != "chapter_1_binary_search":
            _mark_mission_completed(learner_profile, "mission_4_dreamer_boss")
            learner_profile["escaped_vault"] = True
            learner_profile["monster_distance"] = 100
        else:
            learner_profile["monster_distance"] = _clamp_monster_distance(
                int(learner_profile.get("monster_distance", 65)) + 20
            )
            _mark_mission_completed(learner_profile, "mission_3_teach_alex")
            _mark_mission_unlocked(learner_profile, "mission_4_dreamer_boss")
    elif req.action == "fold_to_peer":
        _record_mission_mistake(
            learner_profile,
            "Mission 3 Teach Alex: folded under peer pushback (sycophancy).",
            distance_delta=-15,
        )
    else:
        _record_mission_mistake(
            learner_profile,
            "Mission 3 Teach Alex: guessed fix without termination proof.",
            distance_delta=-10,
        )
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
    chapter = _get_chapter_by_id(record.chapter_id)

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
    """Run 4-stage offline Dreamer consolidation across Missions 1-3 and unlock Mission 4 Boss."""
    record = _get_session_record(req.session_id)
    state = record.state
    current_chapter = _get_chapter_by_id(record.chapter_id)
    profile = QUEST_PACK["profiles_by_id"][record.learner_id]
    learner_profile = _get_or_init_learner_profile(profile, persist_if_missing=True)
    _ensure_mission_fields(learner_profile)
    cross_mission_mistakes = list(learner_profile.get("mission_mistakes") or [])

    pruned_logs = [
        PrunedLogSchema(
            log_id=item["log_id"],
            original_text=item["text"],
            reason_pruned=item.get("reason_stale") or "Stale trace pruned during Dreamer Stage 3.",
        )
        for item in record.seeded_logs
        if item.get("is_stale")
    ]

    retained_events = (
        [item["text"] for item in record.seeded_logs if not item.get("is_stale")]
        + [f"[{entry.event_type}] {entry.summary}" for entry in record.step_logs]
        + [f"[CROSS_MISSION_MISTAKE] {mistake}" for mistake in cross_mission_mistakes]
    )

    raw_log_count = (
        len(record.seeded_logs) + len(record.step_logs) + len(cross_mission_mistakes)
    )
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

    unlocked_chapter_raw = _get_chapter_by_id(unlocked_chapter_id)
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
            f"Dreamer ({outcome_branch}) gathered {len(cross_mission_mistakes)} cross-mission mistakes, "
            f"pruned {pruned_log_count} stale logs, and unlocked {unlocked_chapter_raw['title']}."
        ),
        guardrail_enforced=True,
        details={
            "outcome_branch": outcome_branch,
            "unlocked_chapter_id": unlocked_chapter_raw["chapter_id"],
            "pruned_log_count": pruned_log_count,
            "cross_mission_mistake_count": len(cross_mission_mistakes),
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

    if not record.generated_quest_id:
        _mark_mission_unlocked(learner_profile, "mission_4_dreamer_boss")
        if state.flaw_resolved and record.chapter_id == "chapter_1_binary_search":
            _mark_mission_completed(learner_profile, "mission_3_teach_alex")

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
        cross_mission_mistakes=cross_mission_mistakes,
        monster_distance=int(learner_profile.get("monster_distance", 65)),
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


def _load_generated_chapters(
    learner_id: str, limit: int
) -> list[GeneratedChapterRecordSchema]:
    """Read shared records using the fields this backend supports."""
    fields = GeneratedChapterRecordSchema.model_fields
    return [
        GeneratedChapterRecordSchema.model_validate(
            {key: value for key, value in item.items() if key in fields}
        )
        for item in STORE.list_generated_chapters(learner_id, limit=limit)
    ]


def _ordered_generated_quests(learner_id: str) -> list[GeneratedChapterRecordSchema]:
    """Keep the order stable as new lecture quests are uploaded."""
    return sorted(
        _load_generated_chapters(learner_id, limit=10),
        key=lambda record: (record.created_at_utc, record.chapter_id),
    )


@app.get(
    "/learner/{learner_id}/roadmap",
    response_model=LearnerRoadmapResponse,
    tags=["Learner"],
)
def get_learner_roadmap(learner_id: str) -> LearnerRoadmapResponse:
    """Return weeks (Screen 1), 4-mission arc (Screen 2), and Dreamer Boss choice (Screen 5)."""
    profile = _resolve_profile(learner_id)
    canonical_id = profile["learner_id"]
    learner_profile = _get_or_init_learner_profile(profile, persist_if_missing=False)
    _ensure_mission_fields(learner_profile)

    unlocked_missions = set(
        learner_profile.get("unlocked_missions") or ["mission_1_trace"]
    )
    completed_missions = set(learner_profile.get("completed_missions") or [])
    monster_distance = int(learner_profile.get("monster_distance", 65))
    escaped_vault = bool(learner_profile.get("escaped_vault", False))

    recent_dreams = STORE.list_dream_history(canonical_id, limit=5)
    generated_records = _ordered_generated_quests(canonical_id)

    ch1 = QUEST_PACK["chapters_by_id"]["chapter_1_binary_search"]
    boss_cid, dreamer_flaw_choice = _choose_boss_chapter_for_learner(
        learner_profile, recent_dreams, profile
    )
    boss_ch = _get_chapter_by_id(boss_cid)

    def _status_for(mission_id: str) -> str:
        if mission_id in completed_missions:
            return "completed"
        if mission_id in unlocked_missions:
            return "unlocked"
        return "locked"

    m1_status = _status_for("mission_1_trace")
    m2_status = _status_for("mission_2_patch")
    m3_status = _status_for("mission_3_teach_alex")
    m4_status = _status_for("mission_4_dreamer_boss")

    week1_missions = [
        RoadmapMissionSchema(
            mission_id="mission_1_trace",
            mission_type="trace",
            chapter_id=ch1["chapter_id"],
            slug=ch1["slug"],
            mission_number=1,
            title="Door 1: Pointer Trace Lock",
            room_name="Gate 1 · Trace Lock",
            difficulty="Step 1",
            status=m1_status,  # type: ignore[arg-type]
            locked=m1_status == "locked",
            unlock_condition="Always unlocked (Mission 1)",
            story_beat="The Glitch Hound blocks Gate 1. Trace every array pointer step to crack the lock.",
            mission_brief="Predict left, right, mid, and the branch action for every binary search step.",
            practical_example=ch1.get("practical_example"),
            flaw_focus="Pointer trace across closed intervals",
            practice=_practice_state(learner_profile, None, QUEST_MISSIONS[0]),
            trace_puzzle=build_trace_puzzle(
                "mission_1_trace", "binary_search", arr=[1, 3, 5, 7, 9, 11, 13], target=9
            ),
        ),
        RoadmapMissionSchema(
            mission_id="mission_2_patch",
            mission_type="patch",
            chapter_id=ch1["chapter_id"],
            slug=ch1["slug"],
            mission_number=2,
            title="Door 2: Bridge Patch Repair",
            room_name="Gate 2 · Bridge Patch",
            difficulty="Step 2",
            status=m2_status,  # type: ignore[arg-type]
            locked=m2_status == "locked",
            unlock_condition="Pass Mission 1 (Trace Lock)",
            story_beat="The vault bridge collapsed. Order the code blocks and fix the loop guard to pass 3 Python checks.",
            mission_brief="Arrange the 4 code blocks and select the safe loop boundary condition.",
            practical_example=ch1.get("practical_example"),
            flaw_focus="Loop guard condition on single-element bounds",
            practice=_practice_state(learner_profile, None, QUEST_MISSIONS[1]),
            patch_puzzle=build_patch_puzzle("mission_2_patch", "binary_search"),
        ),
        RoadmapMissionSchema(
            mission_id="mission_3_teach_alex",
            mission_type="teach_alex",
            chapter_id=ch1["chapter_id"],
            slug=ch1["slug"],
            mission_number=3,
            title="Door 3: Teach Alex the Concept",
            room_name="Gate 3 · Concept Desk",
            difficulty="Step 3",
            status=m3_status,  # type: ignore[arg-type]
            locked=m3_status == "locked",
            unlock_condition="Pass Mission 2 (Bridge Patch)",
            story_beat="Alex misunderstands why left <= right stops cleanly. Pick the true invariant and explain why it holds.",
            mission_brief="Choose the valid concept rule and teach Alex why the edge case needs it.",
            practical_example=ch1.get("practical_example"),
            flaw_focus=str(CHAPTER_ROADMAP_META["chapter_1_binary_search"]["flaw_focus"]),
            practice=_practice_state(learner_profile, None, QUEST_MISSIONS[2]),
            teach_puzzle=build_teach_puzzle("mission_3_teach_alex", "binary_search"),
        ),
        RoadmapMissionSchema(
            mission_id="mission_4_dreamer_boss",
            mission_type="dreamer_boss",
            chapter_id=boss_ch["chapter_id"],
            slug=boss_ch["slug"],
            review_mistakes=_quest_review_mistakes(learner_profile, None),
            mission_number=4,
            title=f"Door 4: Correct Alex's Boss Bug ({boss_ch['room_name']})",
            room_name=boss_ch["room_name"],
            difficulty="Boss Flaw",
            status=m4_status,  # type: ignore[arg-type]
            locked=m4_status == "locked",
            unlock_condition="Clear Mission 3 (Teach Alex)",
            story_beat="Dreamer injected your weak spot into Alex's code. Pin his bug, break it in Python, and hold firm to escape.",
            mission_brief=boss_ch.get("mission_brief"),
            practical_example=boss_ch.get("practical_example"),
            flaw_focus=str(
                CHAPTER_ROADMAP_META.get(boss_cid, {}).get(
                    "flaw_focus", boss_ch["mastery_skill_key"]
                )
            ),
        ),
    ]

    completed_count = sum(1 for item in week1_missions if item.status == "completed")
    total_missions = len(week1_missions)
    completion_pct = round((completed_count / total_missions) * 100)
    prior_quest_cleared = _quest_is_cleared(learner_profile, None)
    week1_status = "completed" if prior_quest_cleared else "unlocked"

    weeks: list[RoadmapWeekSchema] = [
        RoadmapWeekSchema(
            week_number=1,
            title="Week 1: Escape the Glitch Vault",
            subtitle="4-mission monster escape (Trace -> Patch -> Teach Alex Concept -> Dreamer Boss Code)",
            status=week1_status,  # type: ignore[arg-type]
            locked=False,
            coming_soon=False,
            missions=week1_missions,
        )
    ]

    for idx, gen in enumerate(generated_records, start=2):
        algo = gen.parsed_summary.matched_algorithm
        boss_template_id = _boss_chapter_id_for_algorithm(algo)
        boss_template = _get_chapter_by_id(boss_template_id)
        progress = _mission_progress(learner_profile, gen.chapter_id)
        completed = set(progress["completed_missions"])
        unlocked = set(progress["unlocked_missions"]) if prior_quest_cleared else set()
        gen_missions = [
            RoadmapMissionSchema(
                mission_id=plan.mission_id,
                mission_type=plan.mission_type,
                chapter_id=gen.chapter_id,
                slug=(
                    boss_template["slug"]
                    if plan.mission_type == "dreamer_boss"
                    else gen.chapter_id
                ),
                mission_number=plan.mission_number,
                title=plan.title,
                room_name=gen.storyline.storyline_title,
                difficulty=f"Generated · {gen.week_label}",
                status=(
                    "locked"
                    if QUEST_MISSIONS[plan.mission_number - 1] not in unlocked
                    else "completed"
                    if QUEST_MISSIONS[plan.mission_number - 1] in completed
                    else "unlocked"
                ),
                locked=QUEST_MISSIONS[plan.mission_number - 1] not in unlocked,
                unlock_condition="Clear the previous door." if prior_quest_cleared else "Clear the previous quest’s final door.",
                story_beat=plan.story_beat,
                mission_brief=(
                    boss_template.get("mission_brief")
                    if plan.mission_type == "dreamer_boss"
                    else plan.objective
                ),
                practical_example=", ".join(gen.parsed_summary.extracted_topics[:3]),
                flaw_focus=f"Algorithm practice ({algo})",
                practice=(
                    _practice_state(learner_profile, gen.chapter_id, QUEST_MISSIONS[plan.mission_number - 1])
                    if plan.mission_type != "dreamer_boss" else None
                ),
                review_mistakes=(
                    _quest_review_mistakes(learner_profile, gen.chapter_id)
                    if plan.mission_type == "dreamer_boss" else []
                ),
                trace_puzzle=gen.trace_puzzle if plan.mission_type == "trace" else None,
                patch_puzzle=gen.patch_puzzle if plan.mission_type == "patch" else None,
                teach_puzzle=(
                    (gen.teach_puzzle or build_teach_puzzle("mission_3_teach_alex", algo))
                    if plan.mission_type == "teach_alex"
                    else None
                ),
            )
            for plan in gen.storyline.missions
        ]
        this_quest_cleared = prior_quest_cleared and _quest_is_cleared(learner_profile, gen.chapter_id)
        weeks.append(
            RoadmapWeekSchema(
                week_number=idx,
                title=gen.storyline.chapter_title[:120],
                subtitle=gen.storyline.storyline_hook[:200],
                status="completed" if this_quest_cleared else "unlocked" if prior_quest_cleared else "locked",
                locked=not prior_quest_cleared,
                coming_soon=False,
                missions=gen_missions,
            )
        )
        prior_quest_cleared = this_quest_cleared

    placeholder_weeks = [
        ("Week 2: Sorting & Invariants", "Upload slides or finish Week 1"),
        ("Week 3: Trees & Recursion", "Upload slides to unlock"),
    ]
    for title_txt, sub_txt in placeholder_weeks:
        if len(weeks) >= 3:
            break
        weeks.append(
            RoadmapWeekSchema(
                week_number=len(weeks) + 1,
                title=title_txt,
                subtitle=sub_txt,
                status="locked",
                locked=True,
                coming_soon=True,
                missions=[],
            )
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
        storyline_title="Escape the Glitch Vault",
        monster_name="The Off-by-One Glitch Hound",
        monster_distance=monster_distance,
        escaped_vault=escaped_vault,
        generated_chapters=generated_records,
    )


@app.post("/mission/trace", response_model=TraceMissionResponse, tags=["Missions"])
def submit_trace_mission(req: TraceMissionRequest) -> TraceMissionResponse:
    """Deterministically grade Mission 1 (Trace Lock) without calling any LLM."""
    profile = _resolve_profile(req.learner_id)
    canonical_id = profile["learner_id"]
    learner_profile = _get_or_init_learner_profile(profile)

    chapter, quest_id = _resolve_practice_chapter(learner_profile, req.chapter_id, QUEST_MISSIONS[0])
    algorithm = chapter["algorithm"] if chapter else "binary_search"

    try:
        puzzle = build_trace_puzzle(
            mission_id=req.mission_id,
            algorithm=algorithm,
            arr=list(req.array) if req.array is not None else None,
            target=req.target,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    passed, correct_count, total_steps, step_results, mistakes = grade_trace_mission(
        puzzle.array, puzzle.target, req.steps, algorithm=algorithm
    )

    learner_profile, practice, _ = _finish_practice_attempt(
        profile, quest_id, 0, req.attempt_id, passed, mistakes, trace_practice_guide(puzzle, step_results)
    )
    next_mission_id = QUEST_MISSIONS[1] if practice.outcome else None
    if practice.outcome == "walkthrough":
        story_feedback = "You can keep going. Read the sample solution before continuing the story."
    elif practice.outcome == "solved":
        story_feedback = "You solved it. See how the sample solution works, then continue the story."
    else:
        story_feedback = "Take another look. A new hint is available when you want it."

    return TraceMissionResponse(
        learner_id=canonical_id,
        mission_id=req.mission_id,
        practice=practice,
        passed=passed,
        correct_count=correct_count,
        total_steps=total_steps,
        step_results=step_results,
        mistakes_logged=mistakes,
        monster_distance=int(learner_profile["monster_distance"]),
        **_mission_progress(learner_profile, quest_id),
        next_mission_id=next_mission_id,
        story_feedback=story_feedback,
    )


@app.post("/mission/patch", response_model=PatchMissionResponse, tags=["Missions"])
def submit_patch_mission(req: PatchMissionRequest) -> PatchMissionResponse:
    """Deterministically grade Mission 2 (Bridge Patch) across real Python test cases."""
    profile = _resolve_profile(req.learner_id)
    canonical_id = profile["learner_id"]
    learner_profile = _get_or_init_learner_profile(profile)

    chapter, quest_id = _resolve_practice_chapter(learner_profile, req.chapter_id, QUEST_MISSIONS[1])
    algorithm = chapter["algorithm"] if chapter else "binary_search"

    passed, order_correct, condition_correct, test_results, mistakes = (
        grade_patch_mission(
            req.ordered_block_ids, req.selected_condition_id, algorithm=algorithm
        )
    )

    learner_profile, practice, _ = _finish_practice_attempt(
        profile, quest_id, 1, req.attempt_id, passed, mistakes, patch_practice_guide(algorithm)
    )
    next_mission_id = QUEST_MISSIONS[2] if practice.outcome else None
    if practice.outcome == "walkthrough":
        story_feedback = "You can keep going. Read the sample solution before continuing the story."
    elif practice.outcome == "solved":
        story_feedback = "You solved it. See how the sample solution works, then continue the story."
    else:
        story_feedback = "Take another look. A new hint is available when you want it."

    return PatchMissionResponse(
        learner_id=canonical_id,
        mission_id=req.mission_id,
        practice=practice,
        passed=passed,
        order_correct=order_correct,
        condition_correct=condition_correct,
        test_results=test_results,
        mistakes_logged=mistakes,
        monster_distance=int(learner_profile["monster_distance"]),
        **_mission_progress(learner_profile, quest_id),
        next_mission_id=next_mission_id,
        story_feedback=story_feedback,
    )


@app.post("/mission/teach", response_model=TeachMissionResponse, tags=["Missions"])
def submit_teach_mission(req: TeachMissionRequest) -> TeachMissionResponse:
    """Grade Mission 3 (Teach Alex the Concept) and prepare Dreamer's Mission 4 Boss flaw."""
    clean_explanation = req.student_explanation.strip()
    if len(clean_explanation) < 5:
        raise HTTPException(
            status_code=422,
            detail="student_explanation must contain at least 5 non-whitespace characters.",
        )

    profile = _resolve_profile(req.learner_id)
    canonical_id = profile["learner_id"]
    learner_profile = _get_or_init_learner_profile(profile)

    chapter, quest_id = _resolve_practice_chapter(learner_profile, req.chapter_id, QUEST_MISSIONS[2])
    algorithm = chapter["algorithm"] if chapter else "binary_search"
    puzzle = build_teach_puzzle(mission_id=req.mission_id, algorithm=algorithm)

    passed, option_correct, explanation_clear, matched_concepts, mistakes = (
        grade_teach_mission(algorithm, req.selected_option_id, clean_explanation)
    )
    peer_response, ai_source, model_id = BEDROCK_CLIENT.generate_teach_reaction(
        concept_title=puzzle.concept_title,
        alex_question=puzzle.alex_question,
        student_explanation=clean_explanation,
        passed=passed,
        option_correct=option_correct,
        matched_concepts=matched_concepts,
        demo_mode=req.demo_mode,
    )

    learner_profile, practice, flaw_choice = _finish_practice_attempt(
        profile, quest_id, 2, req.attempt_id, passed, mistakes, teach_practice_guide(algorithm)
    )
    next_mission_id = QUEST_MISSIONS[3] if practice.outcome else None
    if practice.outcome == "walkthrough":
        story_feedback = "You can keep going. Read the sample solution before continuing the story."
    elif practice.outcome == "solved":
        story_feedback = "You solved it. See how the sample solution works, then continue the story."
    else:
        story_feedback = "Take another look. A new hint is available when you want it."

    return TeachMissionResponse(
        learner_id=canonical_id,
        mission_id=req.mission_id,
        practice=practice,
        passed=passed,
        option_correct=option_correct,
        explanation_clear=explanation_clear,
        matched_concepts=matched_concepts,
        mistakes_logged=mistakes,
        monster_distance=int(learner_profile["monster_distance"]),
        **_mission_progress(learner_profile, quest_id),
        next_mission_id=next_mission_id,
        dreamer_flaw_choice=flaw_choice,
        peer_response=peer_response,
        ai_source=ai_source,  # type: ignore[arg-type]
        model_id=model_id,
        story_feedback=story_feedback,
    )


@app.post(
    "/chapters/generate",
    response_model=GeneratedChapterRecordSchema,
    tags=["Content"],
)
def generate_chapter_from_uploads(
    slides_file: UploadFile = File(...),
    exercise_file: Optional[UploadFile] = File(default=None),
    learner_id: str = Form(default="student_a"),
    week_label: str = Form(default="Week 2"),
    theme: str = Form(default="Escape the Glitch Vault"),
    demo_mode: bool = Form(default=False),
) -> GeneratedChapterRecordSchema:
    """Parse uploaded PDF/TXT slides and exercise sheet, then build a 4-mission storyline chapter."""
    profile = _resolve_profile(learner_id)
    canonical_id = profile["learner_id"]
    clean_week = week_label.strip() or "Week 2"
    clean_theme = theme.strip() or "Escape the Glitch Vault"

    slides_bytes = slides_file.file.read()
    try:
        slides_doc = extract_document_text(
            slides_file.filename or "slides.txt", slides_bytes
        )
    except Exception as exc:
        raise HTTPException(
            status_code=422, detail=f"Invalid slides_file: {exc}"
        ) from exc

    sheet_doc = None
    if exercise_file is not None and (exercise_file.filename or "").strip():
        sheet_bytes = exercise_file.file.read()
        if sheet_bytes:
            try:
                sheet_doc = extract_document_text(
                    exercise_file.filename or "exercises.txt", sheet_bytes
                )
            except Exception as exc:
                raise HTTPException(
                    status_code=422, detail=f"Invalid exercise_file: {exc}"
                ) from exc

    signals = extract_course_signals(
        slides_doc.text,
        sheet_doc.text if sheet_doc else "",
        slide_count=slides_doc.page_count,
    )
    saved_note = STORE.save_lecture_note(
        learner_id=canonical_id,
        title=f"{clean_week} Slides: {slides_doc.filename}"[:160],
        topic=", ".join(signals.topics[:2])[:80] or "Algorithms",
        content=(
            slides_doc.text[:15000]
            + (f"\n\n--- EXERCISE SHEET ---\n{sheet_doc.text[:4000]}" if sheet_doc else "")
        )[:20000],
    )

    storyline, ai_source, model_id = BEDROCK_CLIENT.generate_storyline_chapter(
        week_label=clean_week,
        theme=clean_theme,
        topics=signals.topics,
        exercise_prompts=signals.exercise_prompts,
        matched_algorithm=signals.matched_algorithm,
        demo_mode=demo_mode,
    )
    trace_puzzle = build_trace_puzzle(
        mission_id="mission_1_trace", algorithm=signals.matched_algorithm
    )
    patch_puzzle = build_patch_puzzle(
        mission_id="mission_2_patch", algorithm=signals.matched_algorithm
    )
    teach_puzzle = build_teach_puzzle(
        mission_id="mission_3_teach_alex", algorithm=signals.matched_algorithm
    )

    record = GeneratedChapterRecordSchema(
        chapter_id=f"gen-{uuid.uuid4().hex[:10]}",
        learner_id=canonical_id,
        week_label=clean_week[:64],
        theme=clean_theme[:120],
        created_at_utc=utc_now_iso(include_microseconds=True),
        storage_backend=saved_note.storage_backend,
        s3_key=saved_note.s3_key,
        ai_source=ai_source,  # type: ignore[arg-type]
        model_id=model_id,
        parsed_summary=ParsedDocumentSummarySchema(
            slides_filename=slides_doc.filename[:160],
            exercise_filename=sheet_doc.filename[:160] if sheet_doc else None,
            slide_count=signals.slide_count,
            total_words=max(1, signals.total_words),
            extracted_topics=signals.topics,
            extracted_code_snippets=signals.code_snippets,
            extracted_exercises=signals.exercise_prompts,
            matched_algorithm=signals.matched_algorithm,
        ),
        storyline=storyline,
        trace_puzzle=trace_puzzle,
        patch_puzzle=patch_puzzle,
        teach_puzzle=teach_puzzle,
    )
    STORE.save_generated_chapter(canonical_id, record.model_dump())
    return record


@app.get(
    "/chapters/generated/{learner_id}",
    response_model=GeneratedChaptersListResponse,
    tags=["Content"],
)
def list_generated_chapters(learner_id: str) -> GeneratedChaptersListResponse:
    """List storyline chapters generated from uploaded lecture files."""
    profile = _resolve_profile(learner_id)
    canonical_id = profile["learner_id"]
    items = _load_generated_chapters(canonical_id, limit=10)
    return GeneratedChaptersListResponse(
        learner_id=canonical_id,
        total_chapters=len(items),
        chapters=items,
    )
