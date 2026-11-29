"""Dreamer four-stage pipeline. Ranking is deterministic. The model only writes the challenge text."""

from typing import Any, Callable

from backend.schemas import DreamerFlawChoiceSchema

# Normalized weights. Each term is in [0, 1], so priority is in [0, 1].
FREQUENCY_WEIGHT = 0.5
SEVERITY_WEIGHT = 0.3
RECENCY_WEIGHT = 0.2
MISTAKE_RETENTION = 20


def priority_score(frequency: int, severity: float, recency: float, max_frequency: int) -> float:
    """priority = 0.5 * norm(frequency) + 0.3 * severity + 0.2 * recency.

    frequency is how often the same note appears.
    severity is 1.0 for a failed verifier check and 0.4 for a soft note.
    recency is 1.0 for the newest event and falls toward 0 for older ones.
    """
    freq_norm = 0.0 if max_frequency <= 0 else min(1.0, frequency / max_frequency)
    score = (
        FREQUENCY_WEIGHT * freq_norm
        + SEVERITY_WEIGHT * max(0.0, min(1.0, severity))
        + RECENCY_WEIGHT * max(0.0, min(1.0, recency))
    )
    return round(score, 4)


def collect_mistakes(learner_profile: dict[str, Any]) -> list[str]:
    """Stage 1. Read structured mistake notes already stored on the learner."""
    return [str(item).strip() for item in (learner_profile.get("mission_mistakes") or []) if str(item).strip()]


def clean_mistakes(events: list[str]) -> list[str]:
    """Stage 2. Drop empties and duplicates. Keep the newest MISTAKE_RETENTION notes."""
    seen: set[str] = set()
    cleaned: list[str] = []
    for event in events:
        key = " ".join(event.lower().split())
        if not key or key in seen:
            continue
        seen.add(key)
        cleaned.append(event[:220])
    return cleaned[-MISTAKE_RETENTION:]


def analyze_mistakes(events: list[str]) -> list[dict[str, Any]]:
    """Stage 3. Rank remaining weaknesses. Newest notes rank as more recent."""
    if not events:
        return []
    total = len(events)
    ranked: list[dict[str, Any]] = []
    for index, event in enumerate(events):
        severity = 1.0 if any(word in event.lower() for word in ("off-by-one", "mismatch", "failed", "wrong", "bug")) else 0.4
        recency = 1.0 if total == 1 else index / (total - 1)
        ranked.append(
            {
                "concept": event,
                "frequency": 1,
                "severity": severity,
                "recency": round(recency, 4),
            }
        )
    max_frequency = max(item["frequency"] for item in ranked)
    for item in ranked:
        item["priority"] = priority_score(item["frequency"], item["severity"], item["recency"], max_frequency)
    ranked.sort(key=lambda item: item["priority"], reverse=True)
    return ranked


def top_weakness(learner_profile: dict[str, Any]) -> dict[str, Any] | None:
    """Run collect, clean, and analyze. Return the highest-priority weakness."""
    ranked = analyze_mistakes(clean_mistakes(collect_mistakes(learner_profile)))
    return ranked[0] if ranked else None


def choose_boss_flaw(
    learner_profile: dict[str, Any],
    recent_dreams: list[Any],
    profile: dict[str, Any],
    get_chapter: Callable[[str], dict[str, Any]],
    roadmap_meta: dict[str, dict[str, Any]],
    chapters_by_id: dict[str, dict[str, Any]],
) -> tuple[str, DreamerFlawChoiceSchema]:
    """Stage 4 selection. Pick a boss chapter the verifier can already grade."""
    cross_mission_mistakes = list(learner_profile.get("mission_mistakes") or [])
    weakness = top_weakness(learner_profile)
    if weakness and weakness["concept"] not in cross_mission_mistakes:
        cross_mission_mistakes.insert(0, weakness["concept"])
    active_blind_spots = list(learner_profile.get("active_blind_spots") or [])
    pushback_outcomes = dict(learner_profile.get("pushback_outcomes") or {})
    total_false_positives = int(learner_profile.get("total_false_positives", 0))
    completed_missions = set(learner_profile.get("completed_missions") or [])

    if recent_dreams:
        latest_bp = recent_dreams[0].blueprint
        next_cid = latest_bp.unlocked_chapter_id
        next_meta = roadmap_meta.get(next_cid, {})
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
            chosen_flaw_focus=str(next_meta.get("flaw_focus", "Algorithm boundary check")),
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
        if "misconception" in joined or "sycophancy" in joined or "sycophancy" in active_blind_spots:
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
            boss_cid = "chapter_2a_insertion_sort"
            reason = (
                f"{profile['display_name']} cleared Missions 1 to 3 cleanly. Dreamer escalated Alex's Boss code to Insertion Sort Gate."
            )
        boss_ch = get_chapter(boss_cid)
        boss_meta = roadmap_meta.get(boss_cid, {})
        based_on = mistakes[:6] if mistakes else [
            "Cleared Missions 1 to 3 with zero mistakes — escalated to Transfer Boss"
        ]
        return boss_cid, DreamerFlawChoiceSchema(
            next_chapter_id=boss_ch["chapter_id"],
            next_chapter_slug=boss_ch["slug"],
            next_chapter_title=boss_ch["title"],
            chosen_flaw_focus=str(boss_meta.get("flaw_focus", boss_ch["mastery_skill_key"])),
            reason=reason[:400],
            based_on_mistakes=based_on,
            source="cross_mission_mistakes",
        )

    ch1 = chapters_by_id["chapter_1_binary_search"]
    ch1_meta = roadmap_meta["chapter_1_binary_search"]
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
