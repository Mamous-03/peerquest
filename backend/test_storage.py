"""Automated verification suite for PeerQuest Milestone 3 persistence, monitor, and reset."""

from contextlib import contextmanager
from decimal import Decimal
import json
import os
from pathlib import Path
import socket
import sys
import threading
import time
from typing import Any, Iterator, Optional
import urllib.error
import urllib.request

import uvicorn

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

import backend.main as main_module
from backend.schemas import StepLogEntry
from backend.storage import PeerQuestStore, _from_ddb, _to_ddb


def _assert(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _http_request(
    base_url: str,
    method: str,
    path: str,
    payload: Optional[dict[str, Any]] = None,
    origin: Optional[str] = None,
) -> tuple[int, dict[str, str], Any]:
    headers: dict[str, str] = {"Accept": "application/json"}
    if origin:
        headers["Origin"] = origin
    data: Optional[bytes] = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")

    req = urllib.request.Request(
        f"{base_url}{path}",
        data=data,
        headers=headers,
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8")
            resp_headers = {k.lower(): v for k, v in resp.headers.items()}
            return resp.status, resp_headers, json.loads(raw)
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        resp_headers = {k.lower(): v for k, v in err.headers.items()}
        try:
            body = json.loads(raw)
        except json.JSONDecodeError:
            body = raw
        return err.code, resp_headers, body


@contextmanager
def _run_test_server() -> Iterator[str]:
    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    config = uvicorn.Config(
        main_module.app, host="127.0.0.1", port=port, log_level="warning"
    )
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        ready = False
        for _ in range(50):
            try:
                status, _, _ = _http_request(base_url, "GET", "/health")
                if status == 200:
                    ready = True
                    break
            except Exception:
                time.sleep(0.1)
        _assert(ready, "FastAPI test server did not start in time")
        yield base_url
    finally:
        server.should_exit = True
        thread.join(timeout=5)


def test_storage_unit_memory_and_ddb_helpers() -> None:
    """Verify PeerQuestStore memory mode and DynamoDB Decimal normalization helpers."""
    converted = _to_ddb({"flag": True, "count": 4, "ratio": 1.25, "items": [2.5, False]})
    _assert(isinstance(converted["flag"], bool) and converted["flag"] is True, "bool must stay bool")
    _assert(converted["ratio"] == Decimal("1.25"), "float must convert to Decimal")

    restored = _from_ddb(
        {
            "int_dec": Decimal("42"),
            "float_dec": Decimal("1.5"),
            "nested": [Decimal("7"), True],
        }
    )
    _assert(type(restored["int_dec"]) is int and restored["int_dec"] == 42, "integral Decimal -> int")
    _assert(type(restored["float_dec"]) is float and restored["float_dec"] == 1.5, "fractional Decimal -> float")
    _assert(type(restored["nested"][0]) is int, "nested integral Decimal -> int")

    store = PeerQuestStore(use_memory=True)
    _assert(store.storage_mode == "memory", "Expected memory storage_mode")
    _assert(not store.s3_ready, "Expected s3_ready=False in memory mode")
    _assert(store.dynamodb_table.startswith("team11-"), "Expected team11- DynamoDB table")
    _assert(store.s3_bucket.startswith("team11-"), "Expected team11- S3 bucket")

    store.save_session(
        {
            "session_id": "sess-unit-1",
            "learner_id": "student_a",
            "chapter_id": "chapter_1_binary_search",
            "state": {"session_id": "sess-unit-1"},
        }
    )
    loaded = store.load_session("sess-unit-1")
    _assert(loaded is not None and loaded["learner_id"] == "student_a", "Session load mismatch")

    entry = StepLogEntry(
        log_id="log-001",
        timestamp_utc="2026-11-28T12:00:00Z",
        session_id="sess-unit-1",
        chapter_id="chapter_1_binary_search",
        step_stage=2,
        event_type="SESSION_START",
        summary="Unit test log entry.",
        guardrail_enforced=False,
        details={},
    )
    store.append_step_log(entry)
    store.append_step_log(entry)
    logs = store.load_step_logs("sess-unit-1")
    _assert(len(logs) == 1 and logs[0].log_id == "log-001", "Step logs must deduplicate by log_id")

    note = store.save_lecture_note(
        learner_id="student_a",
        title="Loop Invariant Notes",
        content="Left <= right preserves the search space invariant.",
        topic="Binary Search",
    )
    listed = store.list_lecture_notes("student_a")
    _assert(len(listed) == 1 and listed[0].note_id == note.note_id, "Memory note round-trip failed")
    _assert(store.delete_lecture_note("student_a", note.note_id), "Memory note delete failed")
    _assert(store.list_lecture_notes("student_a") == [], "Deleted note must disappear")

    prev_env = os.environ.get("CORS_ORIGINS")
    try:
        os.environ["CORS_ORIGINS"] = "https://peerquest.example.com, http://127.0.0.1:3001"
        origins = main_module._build_cors_origins()
        _assert("http://localhost:3000" in origins, "Default localhost:3000 origin must stay")
        _assert("https://peerquest.example.com" in origins, "Extra CORS_ORIGINS origin missing")
        _assert("http://127.0.0.1:3001" in origins, "Second extra CORS_ORIGINS origin missing")
    finally:
        if prev_env is None:
            os.environ.pop("CORS_ORIGINS", None)
        else:
            os.environ["CORS_ORIGINS"] = prev_env

    print("[PASS] PeerQuestStore unit helpers, memory round-trip, and CORS_ORIGINS parsing")


def test_memory_api_persistence_and_reset() -> None:
    """Test restart reload, mastery carryover, reset, sharp length >= 15, and notes in memory mode."""
    original_store = main_module.STORE
    main_module.STORE = PeerQuestStore(use_memory=True)
    main_module.SESSIONS.clear()

    try:
        with _run_test_server() as base_url:
            st_root, _, root_info = _http_request(base_url, "GET", "/")
            _assert(st_root == 200 and root_info["service"] == "peerquest-backend", "GET / failed")

            st, resp_headers, health = _http_request(
                base_url, "GET", "/health", origin="http://localhost:5173"
            )
            _assert(st == 200, f"/health failed: {st}")
            _assert(
                resp_headers.get("access-control-allow-origin") == "http://localhost:5173",
                f"Expected Vite localhost:5173 CORS header, got {resp_headers}",
            )
            _assert(health["storage_mode"] == "memory", f"Expected memory mode, got {health['storage_mode']}")
            _assert(health["s3_ready"] is False, "Expected s3_ready=False in memory mode")
            _assert(health["llm_provider"] in ("bedrock", "openrouter"), "Missing llm_provider in /health")
            _assert("openrouter_configured" in health, "Missing openrouter_configured in /health")
            _assert(bool(health["openrouter_model"]), "Missing openrouter_model in /health")

            # 0. Check GET /chapters lecture_material + initial GET /learner/student_a/roadmap
            st_ch, _, ch_data = _http_request(base_url, "GET", "/chapters")
            _assert(st_ch == 200 and len(ch_data["chapters"]) == 3, "GET /chapters failed")
            _assert(
                all(ch.get("lecture_material") is not None for ch in ch_data["chapters"]),
                "Every chapter must include lecture_material",
            )

            st_rm0, _, rm_init = _http_request(base_url, "GET", "/learner/student_a/roadmap")
            _assert(st_rm0 == 200, f"Initial roadmap failed: {st_rm0}")
            _assert(len(rm_init["weeks"]) == 3, f"Expected 3 weeks, got {len(rm_init['weeks'])}")
            _assert(not rm_init["weeks"][0]["locked"], "Week 1 must start unlocked")
            _assert(rm_init["weeks"][1]["locked"] and rm_init["weeks"][2]["locked"], "Weeks 2 and 3 must be locked")
            _assert(rm_init["completion_pct"] == 0, "Initial completion_pct must be 0")
            m_week1 = rm_init["weeks"][0]["missions"]
            _assert(m_week1[0]["status"] == "unlocked" and not m_week1[0]["locked"], "Mission 1 must start unlocked")
            _assert(m_week1[1]["locked"] and m_week1[2]["locked"], "Missions 2 and 3 must start locked")
            _assert(rm_init["dreamer_flaw_choice"]["source"] == "initial_profile", "Expected initial_profile flaw source")

            # 1. Start student_a Path A session
            st_start, _, start_a = _http_request(
                base_url,
                "POST",
                "/session/start",
                payload={"learner_id": "student_a", "chapter_id": "binary_search_vault"},
            )
            _assert(st_start == 200, f"Start failed: {st_start}")
            sid_a = start_a["session"]["session_id"]

            # Screen 3 AI peer chat (alternative reasoning before bug proof)
            st_chat, _, chat_resp = _http_request(
                base_url,
                "POST",
                "/session/chat",
                payload={
                    "session_id": sid_a,
                    "student_message": "Does your loop still check when only one item remains?",
                    "demo_mode": True,
                },
            )
            _assert(st_chat == 200, f"POST /session/chat failed: {st_chat}")
            _assert(chat_resp["peer_response"]["conceded"] is False, "Chat must not concede prematurely")
            _assert(chat_resp["step_log"]["event_type"] == "PEER_CHAT", "Expected PEER_CHAT step log")

            st_bad_chat, _, _ = _http_request(
                base_url,
                "POST",
                "/session/chat",
                payload={"session_id": sid_a, "student_message": "   ", "demo_mode": True},
            )
            _assert(st_bad_chat == 422, f"Expected 422 for blank student_message, got {st_bad_chat}")

            # Reveal 1 hint + 1 wrong pin to track cumulative metrics
            st_h, _, _ = _http_request(
                base_url, "POST", "/session/hint", payload={"session_id": sid_a}
            )
            _assert(st_h == 200, "Hint failed")

            st_bad_pin, _, _ = _http_request(
                base_url,
                "POST",
                "/session/pin",
                payload={
                    "session_id": sid_a,
                    "line_number": 5,
                    "concept_tool": "Logic / Comparison",
                    "reason": "Checking whether line 5 causes the error.",
                    "demo_mode": True,
                },
            )
            _assert(st_bad_pin == 200, "Wrong pin request failed")

            # Concise 26-char explanation (between 15 and 29 chars) must earn "sharp"
            st_ok_pin, _, pin_ok = _http_request(
                base_url,
                "POST",
                "/session/pin",
                payload={
                    "session_id": sid_a,
                    "line_number": 3,
                    "concept_tool": "Boundary / Termination",
                    "reason": "left < right skips 1 item",
                    "demo_mode": True,
                },
            )
            _assert(st_ok_pin == 200 and pin_ok["pin_correct"], "Pin line 3 must succeed")
            _assert(
                pin_ok["diagnosis_quality"] == "sharp",
                f"Expected concise 26-char diagnosis to be sharp, got {pin_ok['diagnosis_quality']}",
            )

            st_v, _, v_resp = _http_request(
                base_url,
                "POST",
                "/session/verify",
                payload={"session_id": sid_a, "array": [5], "target": 5, "demo_mode": True},
            )
            _assert(st_v == 200 and v_resp["verifier_result"]["bug_confirmed"], "Verify failed")

            # Simulated server restart: clear RAM session cache, reload via GET /session/{id}
            main_module.SESSIONS.clear()
            st_reload, _, reloaded = _http_request(base_url, "GET", f"/session/{sid_a}")
            _assert(st_reload == 200, f"Reload after cache clear failed: {st_reload}")
            _assert(reloaded["session"]["counterexample_broken"] is True, "Reloaded state lost verifier progress")
            _assert(len(reloaded["step_logs"]) >= 5, "Reloaded step logs incomplete")

            # Complete Path A pushback + Dreamer
            st_pb, _, pb_resp = _http_request(
                base_url,
                "POST",
                "/session/pushback",
                payload={
                    "session_id": sid_a,
                    "action": "hold_firm",
                    "student_response": "When left == right, mid shrinks the interval or returns.",
                    "demo_mode": True,
                },
            )
            _assert(st_pb == 200 and pb_resp["room_unlocked"], "Hold firm failed")

            st_dr, _, dr_resp = _http_request(
                base_url,
                "POST",
                "/session/dream",
                payload={"session_id": sid_a, "demo_mode": True},
            )
            _assert(st_dr == 200, "Dream failed")

            # 2. Check Performance Monitor GET /learner/student_a/progress
            st_prog, _, prog_a = _http_request(base_url, "GET", "/learner/student_a/progress")
            _assert(st_prog == 200, f"Progress failed: {st_prog}")
            _assert(prog_a["storage_mode"] == "memory", "Expected memory storage_mode")
            _assert(
                prog_a["mastery_delta"]["Binary Search Boundaries"] == 28,
                f"Expected +28 delta, got {prog_a['mastery_delta']}",
            )
            _assert(
                "chapter_2a_insertion_sort" in prog_a["unlocked_chapters"],
                "Chapter 2A must be unlocked in progress",
            )
            _assert(
                "chapter_1_binary_search" in prog_a["completed_chapters"],
                "Chapter 1 must be completed in progress",
            )
            _assert(prog_a["sessions_completed"] == 1, "Expected sessions_completed=1")
            _assert(prog_a["total_false_positives"] == 1, "Expected total_false_positives=1")
            _assert(prog_a["total_hints_used"] == 1, "Expected total_hints_used=1")
            _assert(prog_a["pushback_outcomes"]["hold_firm"] == 1, "Expected hold_firm count=1")
            _assert(len(prog_a["recent_dreams"]) == 1, "Expected 1 stored Dream history item")

            st_rm_a, _, rm_a = _http_request(base_url, "GET", "/learner/student_a/roadmap")
            _assert(st_rm_a == 200, f"Path A roadmap failed: {st_rm_a}")
            m_a = rm_a["weeks"][0]["missions"]
            _assert(m_a[0]["status"] == "completed", "Mission 1 must be completed after Path A")
            _assert(
                m_a[1]["status"] == "unlocked" and not m_a[1]["locked"],
                "Mission 2 (Insertion Sort Gate) must unlock after Path A",
            )
            _assert(
                rm_a["dreamer_flaw_choice"]["source"] == "dreamer_history"
                and rm_a["dreamer_flaw_choice"]["next_chapter_id"] == "chapter_2a_insertion_sort",
                "Dreamer flaw choice must target chapter_2a_insertion_sort",
            )

            # 3. Cross-session mastery carryover into Chapter 2A
            st_ch2, _, ch2_start = _http_request(
                base_url,
                "POST",
                "/session/start",
                payload={"learner_id": "student_a", "chapter_id": "insertion_sort_gate"},
            )
            _assert(st_ch2 == 200, "Chapter 2A start failed")
            _assert(
                ch2_start["session"]["mastery"] == prog_a["current_mastery"],
                "Chapter 2A session must inherit updated persisted mastery",
            )

            # 4. Reset student_a cleanly
            st_rst, _, rst_a = _http_request(base_url, "POST", "/learner/student_a/reset")
            _assert(st_rst == 200 and rst_a["reset_applied"], "Reset failed")
            _assert(rst_a["cleared_dreams"] >= 1, "Reset must report cleared dreams")
            _assert(
                rst_a["unlocked_chapters"] == ["chapter_1_binary_search"],
                "Reset must restore initial unlocked_chapters",
            )
            _assert(rst_a["completed_chapters"] == [], "Reset must clear completed_chapters")

            st_prog_after, _, prog_after = _http_request(
                base_url, "GET", "/learner/student_a/progress"
            )
            _assert(st_prog_after == 200, "Progress after reset failed")
            _assert(all(v == 0 for v in prog_after["mastery_delta"].values()), "Mastery deltas must be 0 after reset")
            _assert(prog_after["sessions_completed"] == 0, "sessions_completed must be 0 after reset")
            _assert(prog_after["recent_dreams"] == [], "recent_dreams must be empty after reset")

            # 5. Path B blind spot carryover + reset on student_b
            _, _, start_b = _http_request(
                base_url,
                "POST",
                "/session/start",
                payload={"learner_id": "student_b", "chapter_id": "chapter_1_binary_search"},
            )
            sid_b = start_b["session"]["session_id"]
            _http_request(
                base_url,
                "POST",
                "/session/pin",
                payload={
                    "session_id": sid_b,
                    "line_number": 3,
                    "concept_tool": "Boundary / Termination",
                    "reason": "left < right skips left == right.",
                    "demo_mode": True,
                },
            )
            _http_request(
                base_url,
                "POST",
                "/session/verify",
                payload={"session_id": sid_b, "array": [5], "target": 5, "demo_mode": True},
            )
            _http_request(
                base_url,
                "POST",
                "/session/pushback",
                payload={"session_id": sid_b, "action": "fold_to_peer", "demo_mode": True},
            )
            _http_request(
                base_url,
                "POST",
                "/session/dream",
                payload={"session_id": sid_b, "demo_mode": True},
            )
            _, _, prog_b = _http_request(base_url, "GET", "/learner/student_b/progress")
            _assert("sycophancy" in prog_b["active_blind_spots"], "Path B must persist sycophancy blind spot")
            _assert(prog_b["mastery_delta"]["Pushback Resistance"] == -14, "Expected -14 Pushback Resistance delta")
            _, _, ch2b = _http_request(
                base_url,
                "POST",
                "/session/start",
                payload={"learner_id": "student_b", "chapter_id": "pushback_drill"},
            )
            _assert("sycophancy" in ch2b["session"]["blind_spots"], "Chapter 2B must inherit active blind spot")

            st_rm_b, _, rm_b = _http_request(base_url, "GET", "/learner/student_b/roadmap")
            _assert(st_rm_b == 200, f"Path B roadmap failed: {st_rm_b}")
            m_b = rm_b["weeks"][0]["missions"]
            _assert(
                m_b[2]["status"] == "unlocked" and not m_b[2]["locked"],
                "Mission 3 (Targeted Pushback Drill) must unlock after Path B",
            )
            _assert(
                rm_b["dreamer_flaw_choice"]["next_chapter_id"] == "chapter_2b_pushback_drill",
                "Dreamer flaw choice must target chapter_2b_pushback_drill",
            )
            _assert(
                any("sycophancy" in item for item in rm_b["dreamer_flaw_choice"]["based_on_mistakes"]),
                "Dreamer flaw choice must cite sycophancy mistake",
            )
            _http_request(base_url, "POST", "/learner/student_b/reset")

            # 6. Notes upload & list (memory fallback) + validation checks
            st_up, _, up_note = _http_request(
                base_url,
                "POST",
                "/notes/upload",
                payload={
                    "learner_id": "student_a",
                    "title": "Binary Search Notes",
                    "topic": "Binary Search",
                    "content": "Always check single-element bounds when left == right.",
                },
            )
            _assert(st_up == 200, f"Note upload failed: {st_up}")
            _assert(up_note["storage_backend"] == "memory", "Expected memory note backend")
            _assert(up_note["s3_key"].startswith("notes/student_a/"), "Unexpected s3_key prefix")

            st_list, _, notes_list = _http_request(base_url, "GET", "/notes/student_a")
            _assert(st_list == 200 and notes_list["total_notes"] == 1, "Notes list mismatch")
            _assert(notes_list["notes"][0]["note_id"] == up_note["note_id"], "Note ID mismatch")

            st_bad_note, _, _ = _http_request(
                base_url,
                "POST",
                "/notes/upload",
                payload={"learner_id": "student_a", "title": "   ", "content": "Valid note text."},
            )
            _assert(st_bad_note == 422, f"Expected 422 for blank note title, got {st_bad_note}")

            st_404_note, _, _ = _http_request(
                base_url,
                "POST",
                "/notes/upload",
                payload={"learner_id": "unknown_student", "title": "Title", "content": "Valid content."},
            )
            _assert(st_404_note == 404, f"Expected 404 for unknown learner, got {st_404_note}")

            st_del, _, del_note = _http_request(
                base_url, "DELETE", f"/notes/student_a/{up_note['note_id']}"
            )
            _assert(st_del == 200 and del_note["deleted"] is True, "Delete note failed")
            _assert(del_note["storage_backend"] == "memory", "Expected memory delete backend")

            st_list_after, _, notes_after = _http_request(base_url, "GET", "/notes/student_a")
            _assert(st_list_after == 200 and notes_after["total_notes"] == 0, "Deleted note still listed")

            st_bad_del, _, _ = _http_request(base_url, "DELETE", "/notes/student_a/bad.id")
            _assert(st_bad_del == 422, f"Expected 422 for invalid note_id, got {st_bad_del}")

            st_404_del, _, _ = _http_request(base_url, "DELETE", "/notes/unknown_student/note-1")
            _assert(st_404_del == 404, f"Expected 404 for unknown learner delete, got {st_404_del}")

        print("[PASS] Memory-mode persistence, reload, cross-session progress, reset, and notes")
    finally:
        main_module.STORE = original_store
        main_module.SESSIONS.clear()


def test_live_aws_persistence_and_notes() -> None:
    """Verify live DynamoDB and S3 persistence across fresh PeerQuestStore instances."""
    live_store = PeerQuestStore(use_memory=False)
    if live_store.storage_mode != "dynamodb" and not live_store.s3_ready:
        print("[SKIP] Live AWS DynamoDB and S3 tests skipped (resources inactive or IAM restricted)")
        return

    original_store = main_module.STORE
    created_notes: list[tuple[str, str]] = []

    try:
        main_module.STORE = live_store
        main_module.SESSIONS.clear()

        with _run_test_server() as base_url:
            st_h, _, health = _http_request(base_url, "GET", "/health")
            _assert(st_h == 200, f"Live /health failed: {st_h}")
            _assert(health["storage_mode"] == live_store.storage_mode, "/health storage_mode mismatch")
            _assert(health["s3_ready"] == live_store.s3_ready, "/health s3_ready mismatch")

            if live_store.storage_mode == "dynamodb":
                # Clean baseline before live DynamoDB flow
                _http_request(base_url, "POST", "/learner/student_a/reset")
                _http_request(base_url, "POST", "/learner/student_b/reset")

                _, _, start_a = _http_request(
                    base_url,
                    "POST",
                    "/session/start",
                    payload={"learner_id": "student_a", "chapter_id": "chapter_1_binary_search"},
                )
                sid_a = start_a["session"]["session_id"]

                _http_request(
                    base_url,
                    "POST",
                    "/session/pin",
                    payload={
                        "session_id": sid_a,
                        "line_number": 3,
                        "concept_tool": "Boundary / Termination",
                        "reason": "left < right skips 1 item",
                        "demo_mode": True,
                    },
                )
                _http_request(
                    base_url,
                    "POST",
                    "/session/verify",
                    payload={"session_id": sid_a, "array": [5], "target": 5, "demo_mode": True},
                )

                # True server restart simulation: clear RAM cache AND create brand-new PeerQuestStore()
                main_module.SESSIONS.clear()
                main_module.STORE = PeerQuestStore(use_memory=False)
                _assert(main_module.STORE.storage_mode == "dynamodb", "Fresh store lost dynamodb mode")

                st_reload, _, reloaded = _http_request(base_url, "GET", f"/session/{sid_a}")
                _assert(st_reload == 200, f"DynamoDB reload failed: {st_reload}")
                _assert(reloaded["session"]["counterexample_broken"] is True, "DynamoDB session state lost")
                _assert(len(reloaded["step_logs"]) >= 3, "DynamoDB step_logs missing")

                # Finish Path A + Dreamer
                _http_request(
                    base_url,
                    "POST",
                    "/session/pushback",
                    payload={
                        "session_id": sid_a,
                        "action": "hold_firm",
                        "student_response": "When left == right, mid equals both and terminates cleanly.",
                        "demo_mode": True,
                    },
                )
                _http_request(
                    base_url,
                    "POST",
                    "/session/dream",
                    payload={"session_id": sid_a, "demo_mode": True},
                )

                # Fresh PeerQuestStore() reads cross-session progress & dreams from DynamoDB
                main_module.SESSIONS.clear()
                main_module.STORE = PeerQuestStore(use_memory=False)

                st_prog, _, prog_a = _http_request(base_url, "GET", "/learner/student_a/progress")
                _assert(st_prog == 200, f"Live progress failed: {st_prog}")
                _assert(prog_a["storage_mode"] == "dynamodb", "Expected dynamodb storage_mode")
                _assert(
                    "chapter_2a_insertion_sort" in prog_a["unlocked_chapters"],
                    "Chapter 2A unlock did not persist in DynamoDB",
                )
                _assert(len(prog_a["recent_dreams"]) == 1, "Dream history did not persist in DynamoDB")

                _, _, ch2_start = _http_request(
                    base_url,
                    "POST",
                    "/session/start",
                    payload={"learner_id": "student_a", "chapter_id": "insertion_sort_gate"},
                )
                _assert(
                    ch2_start["session"]["mastery"] == prog_a["current_mastery"],
                    "Chapter 2A start did not inherit mastery from DynamoDB",
                )

                # Reset via API, then confirm via another fresh PeerQuestStore()
                st_rst, _, rst_a = _http_request(base_url, "POST", "/learner/student_a/reset")
                _assert(st_rst == 200 and rst_a["reset_applied"], "Live DynamoDB reset failed")

                main_module.SESSIONS.clear()
                main_module.STORE = PeerQuestStore(use_memory=False)
                _, _, prog_after = _http_request(base_url, "GET", "/learner/student_a/progress")
                _assert(prog_after["recent_dreams"] == [], "DynamoDB reset did not clear dreams")
                _assert(
                    all(v == 0 for v in prog_after["mastery_delta"].values()),
                    "DynamoDB reset did not restore initial mastery",
                )
                print("[PASS] Live AWS DynamoDB restart reload, cross-session progress, and demo reset")
            else:
                print("[SKIP] Live DynamoDB checks skipped (storage_mode=memory)")

            if live_store.s3_ready:
                st_up, _, note = _http_request(
                    base_url,
                    "POST",
                    "/notes/upload",
                    payload={
                        "learner_id": "student_a",
                        "title": "TUM IN0007 Live S3 Verification",
                        "topic": "Insertion Sort",
                        "content": "Loop condition j >= 0 ensures arr[0] is compared before placing key.",
                    },
                )
                _assert(st_up == 200, f"Live S3 upload failed: {st_up}")
                _assert(note["storage_backend"] == "s3", f"Expected s3 backend, got {note['storage_backend']}")
                created_notes.append(("student_a", note["note_id"]))

                # Fresh PeerQuestStore() reads note back from S3
                main_module.STORE = PeerQuestStore(use_memory=False)
                st_list, _, notes_list = _http_request(base_url, "GET", "/notes/student_a")
                _assert(st_list == 200 and notes_list["storage_backend"] == "s3", "Live S3 list failed")
                matching = [n for n in notes_list["notes"] if n["note_id"] == note["note_id"]]
                _assert(len(matching) == 1, "Uploaded S3 note not found across fresh store")
                print("[PASS] Live AWS S3 lecture-notes upload and retrieval")
            else:
                print("[SKIP] Live S3 checks skipped (s3_ready=False)")
    finally:
        cleanup_store = PeerQuestStore(use_memory=False)
        for learner_id, note_id in created_notes:
            cleanup_store.delete_lecture_note(learner_id, note_id)
        if cleanup_store.storage_mode == "dynamodb":
            for profile in main_module.QUEST_PACK["profiles"]:
                cleanup_store.reset_learner_profile(
                    profile["learner_id"], dict(profile["initial_mastery"])
                )
        main_module.STORE = original_store
        main_module.SESSIONS.clear()


def main() -> int:
    """Run all Milestone 3 storage, progress monitor, notes, and reset tests."""
    test_storage_unit_memory_and_ddb_helpers()
    test_memory_api_persistence_and_reset()
    test_live_aws_persistence_and_notes()
    print("ALL PEERQUEST STORAGE TESTS PASSED.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
