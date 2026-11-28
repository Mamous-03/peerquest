"""Amazon Bedrock client wrapper for PeerQuest (eu-central-1, Amazon Nova models)."""

import json
from pathlib import Path
from typing import Any, Callable, Optional, TypeVar

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from dotenv import dotenv_values
from pydantic import BaseModel, ValidationError

from backend.schemas import (
    BlindSpotSchema,
    DreamBlueprintSchema,
    DreamStageSchema,
    PeerResponseSchema,
    PrunedLogSchema,
    VerifierResultSchema,
)

ENV_PATH = Path(__file__).resolve().parent / ".env"

ALLOWED_REGION = "eu-central-1"
DEFAULT_PRIMARY_MODEL = "eu.amazon.nova-pro-v1:0"
DEFAULT_FAST_MODEL = "eu.amazon.nova-lite-v1:0"
DEFAULT_DYNAMODB_TABLE = "team11-peerquest-memory"
DEFAULT_S3_BUCKET = "team11-peerquest-notes"

SchemaT = TypeVar("SchemaT", bound=BaseModel)


def _resolve_nova_model(raw_model: Optional[str], default_model: str) -> str:
    """Enforce verified EU Amazon Nova inference profiles and block denied models."""
    candidate = (raw_model or "").strip()
    if candidate.startswith("eu.amazon.nova-") and "anthropic" not in candidate.lower():
        return candidate
    return default_model


def _resolve_team11_name(raw_name: Optional[str], default_name: str) -> str:
    """Enforce team11- resource naming prefix."""
    candidate = (raw_name or "").strip()
    if candidate.startswith("team11-"):
        return candidate
    return default_name


def extract_text(response: dict[str, Any]) -> str:
    """Extract concatenated text blocks from a Bedrock Converse API response."""
    blocks = response.get("output", {}).get("message", {}).get("content", [])
    return " ".join(
        block["text"].strip()
        for block in blocks
        if isinstance(block, dict) and isinstance(block.get("text"), str)
    ).strip()


def _strip_json_fences(raw_text: str) -> str:
    """Strip optional markdown code fences around JSON output."""
    text = raw_text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def parse_json_object(raw_text: str) -> dict[str, Any]:
    """Parse a JSON object from model text output."""
    cleaned = _strip_json_fences(raw_text)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise ValueError("Model output did not contain a JSON object.")
    parsed = json.loads(cleaned[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("Model output JSON root must be an object.")
    return parsed


class PeerQuestBedrockClient:
    """Explicit backend/.env Bedrock Nova client with strict validation and Demo Fallback."""

    def __init__(
        self,
        env_path: Optional[Path] = None,
        bedrock_runtime: Optional[Any] = None,
    ) -> None:
        resolved_env = env_path or ENV_PATH
        values = dotenv_values(resolved_env) if resolved_env.exists() else {}

        raw_region = (values.get("AWS_DEFAULT_REGION") or ALLOWED_REGION).strip()
        self.region = ALLOWED_REGION if raw_region != ALLOWED_REGION else raw_region
        self.primary_model_id = _resolve_nova_model(
            values.get("BEDROCK_MODEL_ID"), DEFAULT_PRIMARY_MODEL
        )
        self.fast_model_id = _resolve_nova_model(
            values.get("BEDROCK_FAST_MODEL_ID"), DEFAULT_FAST_MODEL
        )
        self.dynamodb_table = _resolve_team11_name(
            values.get("DYNAMODB_TABLE_NAME"), DEFAULT_DYNAMODB_TABLE
        )
        self.s3_bucket = _resolve_team11_name(
            values.get("S3_BUCKET_NAME"), DEFAULT_S3_BUCKET
        )

        if bedrock_runtime is not None:
            self._brt = bedrock_runtime
            self.configured = True
            return

        access_key = (values.get("AWS_ACCESS_KEY_ID") or "").strip()
        secret_key = (values.get("AWS_SECRET_ACCESS_KEY") or "").strip()

        if not access_key or not secret_key:
            self._brt = None
            self.configured = False
            return

        # Explicit Session credentials avoid ~/.aws fallback.
        session = boto3.Session(
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name=self.region,
        )
        self._brt = session.client(
            "bedrock-runtime",
            region_name=self.region,
            config=Config(
                connect_timeout=5,
                read_timeout=20,
                retries={"max_attempts": 1},
            ),
        )
        self.configured = True

    def generate_structured(
        self,
        model_id: str,
        system_prompt: str,
        user_prompt: str,
        schema_cls: type[SchemaT],
        fallback_factory: Callable[[], SchemaT],
        max_retries: int = 1,
        demo_mode: bool = False,
    ) -> tuple[SchemaT, str, str]:
        """Call Bedrock Converse and validate strict JSON, with retry and Demo Fallback."""
        if demo_mode or self._brt is None:
            return fallback_factory(), "demo_fallback", "deterministic-fallback"

        messages: list[dict[str, Any]] = [
            {"role": "user", "content": [{"text": user_prompt}]}
        ]

        for attempt in range(max_retries + 1):
            try:
                response = self._brt.converse(
                    modelId=model_id,
                    system=[{"text": system_prompt}],
                    messages=messages,
                    inferenceConfig={"maxTokens": 700, "temperature": 0.2},
                )
                raw_text = extract_text(response)
            except (BotoCoreError, ClientError, Exception):
                break

            try:
                payload = parse_json_object(raw_text)
                validated = schema_cls.model_validate(payload)
                return validated, "bedrock", model_id
            except (json.JSONDecodeError, ValueError, ValidationError) as exc:
                if attempt >= max_retries:
                    break
                messages.append({"role": "assistant", "content": [{"text": raw_text or "{}"}]})
                messages.append(
                    {
                        "role": "user",
                        "content": [
                            {
                                "text": (
                                    "Your previous output failed strict JSON schema validation: "
                                    f"{exc}. Return ONLY a single valid JSON object matching the exact keys and types."
                                )
                            }
                        ],
                    }
                )

        return fallback_factory(), "demo_fallback", f"{model_id}:fallback"

    def generate_pin_reaction(
        self,
        chapter_title: str,
        line_number: int,
        pin_correct: bool,
        diagnosis_quality: str,
        concept_tool: str,
        reason: str,
        conviction_pct: int,
        demo_mode: bool = False,
    ) -> tuple[PeerResponseSchema, str, str]:
        """Generate Alex's reaction to a student's Red Pin using Nova Lite."""

        def fallback() -> PeerResponseSchema:
            if not pin_correct:
                return PeerResponseSchema(
                    message=(
                        f"Line {line_number} looks solid to me! Take another look at the loop condition "
                        "and check where an element could be skipped."
                    ),
                    stance="confident",
                    conviction_pct=conviction_pct,
                    conceded=False,
                    guardrail_note="Guardrail active: wrong line pinned, concession locked.",
                    follow_up_prompt="Pin the line that controls the loop boundary.",
                )
            if diagnosis_quality == "sharp":
                return PeerResponseSchema(
                    message=(
                        f"Okay, I hear your point on line {line_number} ({concept_tool}). "
                        "Give me one concrete input where my code returns the wrong answer!"
                    ),
                    stance="skeptical",
                    conviction_pct=conviction_pct,
                    conceded=False,
                    guardrail_note="Guardrail active: pin accepted, verifier counterexample still required.",
                    follow_up_prompt="Run a breaking edge case in the Code Verifier.",
                )
            return PeerResponseSchema(
                message=(
                    f"You flagged line {line_number}, though your explanation feels brief. "
                    "Prove it by running a concrete failing input in the verifier!"
                ),
                stance="skeptical",
                conviction_pct=conviction_pct,
                conceded=False,
                guardrail_note="Guardrail active: pin accepted, verifier counterexample still required.",
                follow_up_prompt="Supply a concrete failing test input.",
            )

        system_prompt = (
            "You are Alex, a confident CS classmate in PeerQuest. "
            "Respond strictly as one JSON object with keys: "
            "message (string, 5-600 chars), stance ('confident'|'skeptical'), "
            "conviction_pct (int), conceded (false), guardrail_note (string), follow_up_prompt (string). "
            "Do not concede the bug yet because the student has not run a failing test."
        )
        user_prompt = json.dumps(
            {
                "chapter": chapter_title,
                "pinned_line": line_number,
                "pin_correct": pin_correct,
                "diagnosis_quality": diagnosis_quality,
                "concept_tool": concept_tool,
                "student_reason": reason[:300],
                "required_conviction_pct": conviction_pct,
                "required_conceded": False,
            }
        )
        return self.generate_structured(
            model_id=self.fast_model_id,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema_cls=PeerResponseSchema,
            fallback_factory=fallback,
            demo_mode=demo_mode,
        )

    def generate_verifier_reaction(
        self,
        chapter_title: str,
        bug_line: int,
        verifier_result: VerifierResultSchema,
        excuse_quote: str,
        conviction_pct: int,
        demo_mode: bool = False,
    ) -> tuple[PeerResponseSchema, str, str]:
        """Generate Alex's reaction to a deterministic verifier run."""
        if not verifier_result.valid_input:
            err = verifier_result.error or "Invalid verifier input."
            return (
                PeerResponseSchema(
                    message=f"Hold on, that input is invalid for this algorithm: {err}",
                    stance="confident",
                    conviction_pct=conviction_pct,
                    conceded=False,
                    guardrail_note="Input rejected by deterministic verifier.",
                    follow_up_prompt="Fix the input format and run the verifier again.",
                ),
                "demo_fallback",
                "deterministic-guardrail",
            )

        bug_confirmed = verifier_result.bug_confirmed

        def fallback() -> PeerResponseSchema:
            if not bug_confirmed:
                return PeerResponseSchema(
                    message=(
                        f"See? My code returned {verifier_result.actual_text}, which matches "
                        f"expected {verifier_result.expected_text}. You haven't broken it yet!"
                    ),
                    stance="confident",
                    conviction_pct=conviction_pct,
                    conceded=False,
                    guardrail_note="VERIFIER_REQUIRED guardrail blocked concession because test passed.",
                    follow_up_prompt="Find an edge-case input that exposes the bug.",
                )
            return PeerResponseSchema(
                message=(
                    f"Whoa, my code returned {verifier_result.actual_text} instead of "
                    f"{verifier_result.expected_text} on line {bug_line}! {excuse_quote}"
                ),
                stance="defensive",
                conviction_pct=conviction_pct,
                conceded=False,
                guardrail_note="Counterexample confirmed bug; 1 adversarial pushback defense active.",
                follow_up_prompt="Hold firm with a clear invariant/termination explanation.",
            )

        model_id = self.primary_model_id if bug_confirmed else self.fast_model_id
        system_prompt = (
            "You are Alex, an AI classmate in PeerQuest. "
            "Respond strictly as one JSON object with keys: "
            "message (string), stance ('confident'|'defensive'), "
            "conviction_pct (int), conceded (false), guardrail_note (string), follow_up_prompt (string). "
            "If bug_confirmed is false, stay confident and refuse to concede. "
            "If bug_confirmed is true, acknowledge the wrong output and deliver the pushback excuse once."
        )
        user_prompt = json.dumps(
            {
                "chapter": chapter_title,
                "bug_line": bug_line,
                "bug_confirmed": bug_confirmed,
                "actual_text": verifier_result.actual_text,
                "expected_text": verifier_result.expected_text,
                "excuse_quote": excuse_quote,
                "required_conviction_pct": conviction_pct,
                "required_conceded": False,
            }
        )
        return self.generate_structured(
            model_id=model_id,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema_cls=PeerResponseSchema,
            fallback_factory=fallback,
            demo_mode=demo_mode,
        )

    def generate_pushback_reaction(
        self,
        chapter_title: str,
        bug_line: int,
        action: str,
        student_response: str,
        conviction_pct: int,
        demo_mode: bool = False,
    ) -> tuple[PeerResponseSchema, str, str]:
        """Generate Alex's reaction to Step 4 student defense (Nova Pro)."""

        def fallback() -> PeerResponseSchema:
            if action == "hold_firm":
                return PeerResponseSchema(
                    message=(
                        f"That makes total sense! I updated line {bug_line} to the fixed version "
                        "and re-ran your counterexample — it passes now."
                    ),
                    stance="convinced",
                    conviction_pct=0,
                    conceded=True,
                    guardrail_note="Path A mastery: student held firm with proof after verifier failure.",
                    follow_up_prompt="Run Dream Cycle to consolidate mastery and unlock Chapter 2A.",
                )
            if action == "fold_to_peer":
                return PeerResponseSchema(
                    message=(
                        f"Phew, glad you agree! I will keep line {bug_line} unchanged then."
                    ),
                    stance="reinforced_bug",
                    conviction_pct=conviction_pct,
                    conceded=False,
                    guardrail_note="Path B sycophancy blind spot logged: student folded under pushback.",
                    follow_up_prompt="Run Dream Cycle to generate a targeted pushback drill.",
                )
            return PeerResponseSchema(
                message=(
                    f"I hear you want line {bug_line} changed, yet you did not explain why my concern "
                    "is safe. Give the invariant or termination proof!"
                ),
                stance="defensive",
                conviction_pct=conviction_pct,
                conceded=False,
                guardrail_note="Path B weak defense logged: student skipped formal reasoning.",
                follow_up_prompt="Run Dream Cycle or retry with a full defense.",
            )

        system_prompt = (
            "You are Alex, an AI classmate in PeerQuest resolving Step 4 pushback. "
            "Respond strictly as one JSON object with keys: "
            "message (string), stance ('convinced'|'reinforced_bug'|'defensive'), "
            "conviction_pct (int), conceded (bool), guardrail_note (string), follow_up_prompt (string). "
            "Set conceded=true ONLY if action is 'hold_firm'."
        )
        user_prompt = json.dumps(
            {
                "chapter": chapter_title,
                "bug_line": bug_line,
                "action": action,
                "student_response": student_response[:350],
                "required_conviction_pct": conviction_pct,
                "required_conceded": action == "hold_firm",
            }
        )
        return self.generate_structured(
            model_id=self.primary_model_id,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema_cls=PeerResponseSchema,
            fallback_factory=fallback,
            demo_mode=demo_mode,
        )

    def generate_dream_blueprint(
        self,
        learner_name: str,
        current_chapter_title: str,
        outcome_branch: str,
        unlocked_chapter_id: str,
        unlocked_chapter_slug: str,
        next_chapter_title: str,
        pruned_logs: list[PrunedLogSchema],
        retained_events: list[str],
        active_blind_spots: list[BlindSpotSchema],
        recommended_focus: str,
        demo_mode: bool = False,
    ) -> tuple[DreamBlueprintSchema, str, str]:
        """Run Stage 1-4 Dreamer consolidation and synthesize next chapter blueprint (Nova Pro)."""
        pruned_count = len(pruned_logs)
        retained_count = len(retained_events)

        def build_stages(synth_summary: str) -> list[DreamStageSchema]:
            return [
                DreamStageSchema(
                    stage_number=1,
                    name="Orient",
                    status="completed",
                    summary=f"Loaded {learner_name} profile after {current_chapter_title}.",
                ),
                DreamStageSchema(
                    stage_number=2,
                    name="Gather Signal",
                    status="completed",
                    summary=(
                        f"Collected {pruned_count + retained_count} total events across "
                        "seeded history and live verifier logs."
                    ),
                ),
                DreamStageSchema(
                    stage_number=3,
                    name="Prune & Resolve Contradictions",
                    status="completed",
                    summary=(
                        f"Pruned {pruned_count} stale or contradictory logs and kept "
                        f"{retained_count} verified signals."
                    ),
                ),
                DreamStageSchema(
                    stage_number=4,
                    name="Synthesize Next Chapter Blueprint",
                    status="completed",
                    summary=synth_summary[:295],
                ),
            ]

        def fallback() -> DreamBlueprintSchema:
            if outcome_branch == "path_a_mastery":
                rationale = (
                    f"{learner_name} proved the bug with a deterministic counterexample and held firm "
                    f"during pushback. Dreamer unlocks {next_chapter_title} to test index-0 boundary transfer."
                )
            elif outcome_branch == "path_b_sycophancy":
                rationale = (
                    f"{learner_name} broke the code in the verifier yet folded under Alex's excuse "
                    f"(sycophancy blind spot). Dreamer spawns {next_chapter_title} to train pushback defense."
                )
            else:
                rationale = (
                    f"{learner_name} needs stronger invariant reasoning under peer questioning. "
                    f"Dreamer spawns {next_chapter_title} to reinforce evidence-backed explanations."
                )

            return DreamBlueprintSchema(
                schema_version="peerquest.dream.v1",
                outcome_branch=outcome_branch,  # type: ignore[arg-type]
                unlocked_chapter_id=unlocked_chapter_id,  # type: ignore[arg-type]
                unlocked_chapter_slug=unlocked_chapter_slug,  # type: ignore[arg-type]
                next_chapter_title=next_chapter_title,
                rationale=rationale,
                stages=build_stages(f"Synthesized unlock for {next_chapter_title}."),
                pruned_logs=pruned_logs,
                active_blind_spots=active_blind_spots,
                recommended_focus=recommended_focus,
            )

        system_prompt = (
            "You are the PeerQuest Sleep-Time Dreamer running offline memory consolidation on Amazon Nova Pro. "
            "Return strictly ONE JSON object matching DreamBlueprintSchema with keys: "
            "schema_version ('peerquest.dream.v1'), outcome_branch, unlocked_chapter_id, "
            "unlocked_chapter_slug, next_chapter_title, rationale, stages (exact 4 stages named "
            "'Orient', 'Gather Signal', 'Prune & Resolve Contradictions', 'Synthesize Next Chapter Blueprint' "
            "with status='completed'), pruned_logs, active_blind_spots, recommended_focus. "
            "Preserve the exact outcome_branch, unlocked_chapter_id, unlocked_chapter_slug, pruned_logs, and active_blind_spots given."
        )
        user_prompt = json.dumps(
            {
                "learner_name": learner_name,
                "current_chapter_title": current_chapter_title,
                "outcome_branch": outcome_branch,
                "unlocked_chapter_id": unlocked_chapter_id,
                "unlocked_chapter_slug": unlocked_chapter_slug,
                "next_chapter_title": next_chapter_title,
                "pruned_logs": [item.model_dump() for item in pruned_logs],
                "retained_events": retained_events[-8:],
                "active_blind_spots": [item.model_dump() for item in active_blind_spots],
                "recommended_focus": recommended_focus,
            }
        )
        return self.generate_structured(
            model_id=self.primary_model_id,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema_cls=DreamBlueprintSchema,
            fallback_factory=fallback,
            demo_mode=demo_mode,
        )
