"""Checks for the state machine, Dreamer ranking, PDF rejection, and temperature."""

from pathlib import Path
import sys

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.config import LLM_TEMPERATURE
from backend.dreamer import analyze_mistakes, clean_mistakes, priority_score
from backend.parser import extract_document_text
from backend.services.mission_service import MissionSequenceError, guard_door
from backend.state_machine import ensure_mission_fields


def _assert(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def test_temperature_is_zero() -> None:
    _assert(LLM_TEMPERATURE == 0.0, "PDF and chapter generation must use temperature 0.")


def test_locked_door_is_rejected() -> None:
    profile: dict = {}
    ensure_mission_fields(profile)
    try:
        guard_door(profile, "patch")
    except MissionSequenceError:
        return
    raise AssertionError("Door 2 must stay locked until Door 1 is completed.")


def test_priority_formula() -> None:
    score = priority_score(frequency=2, severity=1.0, recency=1.0, max_frequency=2)
    _assert(score == 1.0, f"Full frequency, severity, and recency must score 1. Got {score}.")
    cleaned = clean_mistakes(["off-by-one", "off-by-one", "  "])
    _assert(cleaned == ["off-by-one"], f"Duplicates must be removed. Got {cleaned}.")
    ranked = analyze_mistakes(["wrong pointer", "cleared the easy case"])
    _assert(ranked[0]["priority"] >= ranked[-1]["priority"], "Higher priority must sort first.")


def test_scanned_pdf_asks_for_ocr() -> None:
    # A tiny PDF with one empty page. PyMuPDF or pypdf should find no text.
    empty_pdf = b"""%PDF-1.1
1 0 obj<<>>endobj
2 0 obj<< /Length 0 >>stream
endstream
endobj
trailer<<>>
%%EOF
"""
    try:
        extract_document_text("scan.pdf", empty_pdf)
    except ValueError as exc:
        text = str(exc).lower()
        _assert("ocr" in text or "could not" in text or "readable" in text, str(exc))
        return
    raise AssertionError("An empty PDF must not be treated as course text.")


def main() -> None:
    test_temperature_is_zero()
    test_locked_door_is_rejected()
    test_priority_formula()
    test_scanned_pdf_asks_for_ocr()
    print("architecture tests passed")


if __name__ == "__main__":
    main()
