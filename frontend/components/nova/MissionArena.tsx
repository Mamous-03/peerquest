"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  submitPatchMission,
  submitTeachMission,
  submitTraceMission,
  type PatchMissionResponse,
  type RoadmapMission,
  type TeachMissionResponse,
  type TraceMissionResponse,
  type TraceStepSubmission,
} from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";

function defaultTraceRows(count: number, arrayLen: number): TraceStepSubmission[] {
  return Array.from({ length: count }, (_, idx) => ({
    left: 0,
    right: Math.max(0, arrayLen - 1),
    mid: Math.floor(Math.max(0, arrayLen - 1) / 2),
    next_action: idx === count - 1 ? "found" : "go_right",
  }));
}

export function MissionArena() {
  const searchParams = useSearchParams();
  const weekParam = Number(searchParams.get("week") || "1");
  const missionParam = searchParams.get("mission") || "mission_1_trace";
  const chapterParam = searchParams.get("chapter") || "";

  const { learnerId, roadmap, refreshAll, loading } = usePeerQuest();

  const week = useMemo(() => {
    const wks = roadmap?.weeks ?? [];
    return wks.find((w) => w.week_number === weekParam) ?? wks[0] ?? null;
  }, [roadmap, weekParam]);

  const missions = week?.missions ?? [];
  const mission: RoadmapMission | null = useMemo(
    () =>
      missions.find((m) => m.mission_id === missionParam) ??
      missions.find((m) => m.status === "unlocked") ??
      missions[0] ??
      null,
    [missions, missionParam],
  );
  const door4Mission = missions.find((m) => m.mission_type === "dreamer_boss") ?? null;
  const activeChapterId = chapterParam || mission?.chapter_id || "chapter_1_binary_search";

  // Mission 1 Trace state
  const tracePuzzle = mission?.trace_puzzle ?? null;
  const [traceRows, setTraceRows] = useState<TraceStepSubmission[]>([]);
  const [showTraceHints, setShowTraceHints] = useState(false);
  const [traceSubmitting, setTraceSubmitting] = useState(false);
  const [traceResult, setTraceResult] = useState<TraceMissionResponse | null>(null);

  // Mission 2 Patch state
  const patchPuzzle = mission?.patch_puzzle ?? null;
  const [orderedBlockIds, setOrderedBlockIds] = useState<string[]>([]);
  const [selectedConditionId, setSelectedConditionId] = useState<string>("");
  const [patchSubmitting, setPatchSubmitting] = useState(false);
  const [patchResult, setPatchResult] = useState<PatchMissionResponse | null>(null);

  // Mission 3 Teach state
  const teachPuzzle = mission?.teach_puzzle ?? null;
  const [selectedOptionId, setSelectedOptionId] = useState<string>("");
  const [explanation, setExplanation] = useState<string>("");
  const [teachSubmitting, setTeachSubmitting] = useState(false);
  const [teachResult, setTeachResult] = useState<TeachMissionResponse | null>(null);

  const [arenaError, setArenaError] = useState<string | null>(null);

  useEffect(() => {
    if (tracePuzzle) {
      setTraceRows(defaultTraceRows(tracePuzzle.expected_step_count, tracePuzzle.array.length));
      setTraceResult(null);
      setArenaError(null);
    }
  }, [tracePuzzle?.mission_id, tracePuzzle?.algorithm, tracePuzzle?.expected_step_count]);

  useEffect(() => {
    if (patchPuzzle) {
      setOrderedBlockIds(patchPuzzle.blocks.map((b) => b.block_id));
      setSelectedConditionId(patchPuzzle.condition_options[0]?.condition_id ?? "");
      setPatchResult(null);
      setArenaError(null);
    }
  }, [patchPuzzle?.mission_id, patchPuzzle?.algorithm]);

  useEffect(() => {
    if (teachPuzzle) {
      setSelectedOptionId(teachPuzzle.options[0]?.option_id ?? "");
      setExplanation("");
      setTeachResult(null);
      setArenaError(null);
    }
  }, [teachPuzzle?.mission_id, teachPuzzle?.algorithm]);

  function updateTraceRow(index: number, patch: Partial<TraceStepSubmission>) {
    setTraceRows((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  }

  function moveBlock(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= orderedBlockIds.length) return;
    setOrderedBlockIds((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  }

  async function handleTraceSubmit(event: FormEvent) {
    event.preventDefault();
    if (!tracePuzzle || !mission) return;
    setTraceSubmitting(true);
    setArenaError(null);
    try {
      const res = await submitTraceMission({
        learner_id: learnerId,
        mission_id: mission.mission_id,
        chapter_id: activeChapterId,
        array: tracePuzzle.array,
        target: tracePuzzle.target,
        steps: traceRows,
      });
      setTraceResult(res);
      await refreshAll();
    } catch (err) {
      setArenaError(err instanceof Error ? err.message : "Trace grading failed.");
    } finally {
      setTraceSubmitting(false);
    }
  }

  async function handlePatchSubmit(event: FormEvent) {
    event.preventDefault();
    if (!patchPuzzle || !mission) return;
    setPatchSubmitting(true);
    setArenaError(null);
    try {
      const res = await submitPatchMission({
        learner_id: learnerId,
        mission_id: mission.mission_id,
        chapter_id: activeChapterId,
        ordered_block_ids: orderedBlockIds,
        selected_condition_id: selectedConditionId,
      });
      setPatchResult(res);
      await refreshAll();
    } catch (err) {
      setArenaError(err instanceof Error ? err.message : "Patch grading failed.");
    } finally {
      setPatchSubmitting(false);
    }
  }

  async function handleTeachSubmit(event: FormEvent) {
    event.preventDefault();
    if (!teachPuzzle || !mission) return;
    setTeachSubmitting(true);
    setArenaError(null);
    try {
      const res = await submitTeachMission({
        learner_id: learnerId,
        mission_id: mission.mission_id,
        chapter_id: activeChapterId,
        selected_option_id: selectedOptionId,
        student_explanation: explanation,
        demo_mode: false,
      });
      setTeachResult(res);
      await refreshAll();
    } catch (err) {
      setArenaError(err instanceof Error ? err.message : "Concept grading failed.");
    } finally {
      setTeachSubmitting(false);
    }
  }

  if (loading && !roadmap) {
    return (
      <div className="panel">
        <p className="muted">Loading interactive Glitch Vault mission...</p>
      </div>
    );
  }

  if (!week || !mission) {
    return (
      <div className="panel stack-gap">
        <h2>Mission Not Found</h2>
        <Link className="primary" href="/quest">
          Back to Missions -&gt;
        </Link>
      </div>
    );
  }

  if (mission.mission_type === "dreamer_boss") {
    return (
      <div className="panel stack-gap">
        <h2>Door 4 Launches in the Boss Desk</h2>
        <p className="muted">{mission.story_beat}</p>
        <Link className="primary" href={`/desk/${mission.chapter_id}`}>
          Open Door 4 Boss Arena -&gt;
        </Link>
      </div>
    );
  }

  const monsterDistance = roadmap?.monster_distance ?? 65;

  return (
    <div className="stack-gap">
      <div className="spread">
        <div>
          <p className="quest-kicker" style={{ marginTop: 0 }}>
            Week {week.week_number} · {week.title}
          </p>
          <h1 className="journey-title">{mission.title}</h1>
          <p className="muted" style={{ marginTop: 4 }}>
            {mission.story_beat}
          </p>
        </div>
        <Link className="ghost" href={`/quest?week=${week.week_number}`} style={{ display: "grid", placeItems: "center" }}>
          All 4 Doors
        </Link>
      </div>

      <section className="chase-hud">
        <div className="chase-top">
          <span>
            <strong>{roadmap?.monster_name ?? "The Off-by-One Glitch Hound"}</strong> ·{" "}
            {monsterDistance}m safe lead (mistakes `-10m`, passes `+15m`)
          </span>
          <span className="tag-chip">{roadmap?.learner.display_name}</span>
        </div>
        <div className="chase-track">
          <div className="chase-fill" style={{ width: `${monsterDistance}%` }} />
        </div>
      </section>

      <div className="stepper-row">
        {missions.map((item) => {
          const isCurrent = item.mission_id === mission.mission_id;
          const isDone = item.status === "completed";
          const href =
            item.mission_type === "dreamer_boss"
              ? `/desk/${item.chapter_id}`
              : `/play?week=${week.week_number}&mission=${item.mission_id}&chapter=${item.chapter_id}`;

          return (
            <div
              key={item.mission_id}
              className={`step-node${isCurrent ? " is-current" : ""}${isDone ? " is-done" : ""}`}
            >
              <span className="eyebrow">Door {item.mission_number}</span>
              <strong>{item.room_name}</strong>
              {item.locked ? (
                <small className="muted">Locked</small>
              ) : (
                <Link href={href} style={{ color: "#c4b5fd", fontSize: "0.78rem", fontWeight: 650 }}>
                  {isCurrent ? "Active now" : isDone ? "Cleared (open)" : "Open ->"}
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {arenaError ? <div className="tag-chip is-red">{arenaError}</div> : null}

      {/* MISSION 1: TRACE LOCK */}
      {mission.mission_type === "trace" && tracePuzzle ? (
        <div className="arena-grid">
          <form className="panel stack-gap" onSubmit={handleTraceSubmit}>
            <div className="spread">
              <div>
                <p className="eyebrow">Deterministic Python Grader · Zero AI</p>
                <h2>Trace Every Step Pointer</h2>
              </div>
              <button
                type="button"
                className="chip-btn"
                onClick={() => setShowTraceHints((v) => !v)}
              >
                {showTraceHints ? "Hide Step Hints" : "Show Step Hints"}
              </button>
            </div>

            <div className="stack-gap" style={{ gap: 8 }}>
              <div className="spread">
                <span>Sorted Input Array (`arr`)</span>
                <span className="tag-chip is-green">Target = {tracePuzzle.target}</span>
              </div>
              <div className="array-chips">
                {tracePuzzle.array.map((val, idx) => (
                  <div
                    key={`${idx}-${val}`}
                    className={`array-cell${val === tracePuzzle.target ? " is-target" : ""}`}
                  >
                    <small>idx {idx}</small>
                    <strong>{val}</strong>
                  </div>
                ))}
              </div>
            </div>

            <pre className="code-block-pre">{tracePuzzle.code_lines.join("\n")}</pre>

            <div className="stack-gap" style={{ gap: 8 }}>
              {tracePuzzle.steps.map((promptStep, idx) => {
                const row = traceRows[idx] ?? { left: 0, right: 0, mid: 0, next_action: "found" };
                const stepOutcome = traceResult?.step_results[idx];
                return (
                  <div key={promptStep.step_number} className="stack-gap" style={{ gap: 4 }}>
                    <div className="trace-row">
                      <strong>Step {promptStep.step_number}</strong>
                      <label>
                        <small className="muted">left</small>
                        <input
                          type="number"
                          className="trace-input"
                          value={row.left}
                          onChange={(e) => updateTraceRow(idx, { left: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        <small className="muted">right</small>
                        <input
                          type="number"
                          className="trace-input"
                          value={row.right}
                          onChange={(e) => updateTraceRow(idx, { right: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        <small className="muted">mid</small>
                        <input
                          type="number"
                          className="trace-input"
                          value={row.mid}
                          onChange={(e) => updateTraceRow(idx, { mid: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        <small className="muted">branch</small>
                        <select
                          className="boss-select"
                          value={row.next_action}
                          onChange={(e) =>
                            updateTraceRow(idx, {
                              next_action: e.target.value as TraceStepSubmission["next_action"],
                            })
                          }
                        >
                          <option value="go_right">go_right</option>
                          <option value="go_left">go_left</option>
                          <option value="found">found</option>
                          <option value="not_found">not_found</option>
                        </select>
                      </label>
                    </div>
                    {showTraceHints ? (
                      <small className="muted">{promptStep.hint}</small>
                    ) : null}
                    {stepOutcome ? (
                      <span className={`tag-chip ${stepOutcome.correct ? "is-green" : "is-red"}`}>
                        {stepOutcome.feedback}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <button type="submit" className="primary" disabled={traceSubmitting}>
              {traceSubmitting ? "Checking Pointer Steps..." : "Check Trace in Python ->"}
            </button>
          </form>

          <aside className="panel stack-gap">
            <h2>Gate 1 Result &amp; Telemetry</h2>
            <p className="muted">{mission.mission_brief}</p>
            {mission.practical_example ? (
              <div className="panel" style={{ background: "#110f1f" }}>
                <p className="eyebrow">Real Example</p>
                <p style={{ marginTop: 4, fontSize: "0.88rem" }}>{mission.practical_example}</p>
              </div>
            ) : null}

            {traceResult ? (
              <div className="stack-gap">
                <span className={`tag-chip ${traceResult.passed ? "is-green" : "is-red"}`}>
                  {traceResult.passed
                    ? `PASSED (${traceResult.correct_count}/${traceResult.total_steps} steps exact)`
                    : `FAILED (${traceResult.correct_count}/${traceResult.total_steps} exact)`}
                </span>
                <p>{traceResult.story_feedback}</p>
                {traceResult.mistakes_logged.map((m) => (
                  <p key={m} className="tag-chip is-amber">
                    Logged for Dreamer: {m}
                  </p>
                ))}
                {traceResult.passed ? (
                  <Link
                    className="primary wide"
                    href={`/play?week=${week.week_number}&mission=mission_2_patch&chapter=${activeChapterId}`}
                  >
                    Enter Door 2: Bridge Patch -&gt;
                  </Link>
                ) : null}
              </div>
            ) : (
              <p className="muted">Fill left, right, mid, and branch for every step, then run the Python checker.</p>
            )}
          </aside>
        </div>
      ) : null}

      {/* MISSION 2: BRIDGE PATCH */}
      {mission.mission_type === "patch" && patchPuzzle ? (
        <div className="arena-grid">
          <form className="panel stack-gap" onSubmit={handlePatchSubmit}>
            <div>
              <p className="eyebrow">Deterministic Python Unit Tests · Zero AI</p>
              <h2>Order the Code Blocks &amp; Pick the Safe Guard</h2>
              <p className="muted" style={{ marginTop: 4 }}>
                {patchPuzzle.prompt}
              </p>
            </div>

            <div className="stack-gap" style={{ gap: 8 }}>
              <label style={{ color: "#c4b5fd", fontWeight: 650 }}>1. Reorder Execution Blocks (Top to Bottom)</label>
              <div className="block-sorter">
                {orderedBlockIds.map((bid, idx) => {
                  const block = patchPuzzle.blocks.find((b) => b.block_id === bid);
                  if (!block) return null;
                  return (
                    <div key={bid} className="sort-block">
                      <pre>
                        {idx + 1}. {block.code}
                      </pre>
                      <div className="sort-actions">
                        <button
                          type="button"
                          className="chip-btn"
                          disabled={idx === 0}
                          onClick={() => moveBlock(idx, -1)}
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          className="chip-btn"
                          disabled={idx === orderedBlockIds.length - 1}
                          onClick={() => moveBlock(idx, 1)}
                        >
                          Down
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="stack-gap" style={{ gap: 8 }}>
              <label style={{ color: "#c4b5fd", fontWeight: 650 }}>2. Select the Edge-Case Condition Guard</label>
              {patchPuzzle.condition_options.map((opt) => (
                <button
                  key={opt.condition_id}
                  type="button"
                  className={`guard-choice${selectedConditionId === opt.condition_id ? " is-picked" : ""}`}
                  onClick={() => setSelectedConditionId(opt.condition_id)}
                >
                  <code>{opt.code}</code>
                </button>
              ))}
            </div>

            <button type="submit" className="primary" disabled={patchSubmitting}>
              {patchSubmitting ? "Running 3 Python Unit Tests..." : "Run Bridge Patch Tests in Python ->"}
            </button>
          </form>

          <aside className="panel stack-gap">
            <h2>Gate 2 Test Suite ({patchPuzzle.test_case_descriptions.length} Checks)</h2>
            <ul className="recommend-list">
              {patchPuzzle.test_case_descriptions.map((desc) => (
                <li key={desc} style={{ fontSize: "0.86rem" }}>
                  {desc}
                </li>
              ))}
            </ul>

            {patchResult ? (
              <div className="stack-gap">
                <span className={`tag-chip ${patchResult.passed ? "is-green" : "is-red"}`}>
                  {patchResult.passed ? "BRIDGE REPAIRED · ALL TESTS PASSED" : "BRIDGE FAILED · CHECK EDGE CASE"}
                </span>
                <p>{patchResult.story_feedback}</p>
                {patchResult.test_results.map((tc) => (
                  <div key={tc.label} className="panel" style={{ background: "#110f1f", padding: 12 }}>
                    <div className="spread">
                      <strong style={{ fontSize: "0.84rem" }}>{tc.label}</strong>
                      <span className={`tag-chip ${tc.passed ? "is-green" : "is-red"}`}>
                        {tc.passed ? "PASS" : "FAIL"}
                      </span>
                    </div>
                    <small className="muted">
                      Actual: <code>{tc.actual_text}</code> · Expected: <code>{tc.expected_text}</code>
                    </small>
                  </div>
                ))}
                {patchResult.passed ? (
                  <Link
                    className="primary wide"
                    href={`/play?week=${week.week_number}&mission=mission_3_teach_alex&chapter=${activeChapterId}`}
                  >
                    Enter Door 3: Teach Alex the Concept -&gt;
                  </Link>
                ) : null}
              </div>
            ) : (
              <p className="muted">Order the blocks and select the guard that passes every Python edge case.</p>
            )}
          </aside>
        </div>
      ) : null}

      {/* MISSION 3: TEACH ALEX THE CONCEPT */}
      {mission.mission_type === "teach_alex" && teachPuzzle ? (
        <div className="arena-grid">
          <form className="panel stack-gap" onSubmit={handleTeachSubmit}>
            <div>
              <p className="eyebrow">Mission 3 Concept Desk · Python Rubric + Live Bedrock Nova Lite</p>
              <h2>{teachPuzzle.concept_title}</h2>
            </div>

            <div className="panel" style={{ background: "#131026" }}>
              <p className="eyebrow">Alex Asks You</p>
              <p style={{ marginTop: 4 }}>{teachPuzzle.alex_question}</p>
              <p className="tag-chip is-amber" style={{ marginTop: 10 }}>
                Alex&apos;s Misconception: {teachPuzzle.alex_misconception}
              </p>
            </div>

            <div className="stack-gap" style={{ gap: 8 }}>
              <label style={{ color: "#c4b5fd", fontWeight: 650 }}>1. Pick the True Invariant Rule</label>
              {teachPuzzle.options.map((opt) => (
                <button
                  key={opt.option_id}
                  type="button"
                  className={`teach-option${selectedOptionId === opt.option_id ? " is-picked" : ""}`}
                  onClick={() => setSelectedOptionId(opt.option_id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="upload-field">
              <label htmlFor="teach-expl">
                2. {teachPuzzle.explanation_prompt} ({explanation.trim().length} / min {teachPuzzle.min_explanation_chars} chars)
              </label>
              <textarea
                id="teach-expl"
                rows={4}
                className="upload-input"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Explain in your own words WHY this rule checks every edge case and still terminates cleanly..."
              />
            </div>

            <button type="submit" className="primary" disabled={teachSubmitting}>
              {teachSubmitting ? "Alex is reading your explanation..." : "Teach Alex & Unlock Boss Door ->"}
            </button>
          </form>

          <aside className="panel stack-gap">
            <h2>Alex&apos;s Live Response &amp; Dreamer Handoff</h2>
            {teachResult ? (
              <div className="stack-gap">
                <div className="spread">
                  <span className={`tag-chip ${teachResult.passed ? "is-green" : "is-red"}`}>
                    {teachResult.passed ? "ALEX CONVINCED" : `STANCE: ${teachResult.peer_response.stance.toUpperCase()}`}
                  </span>
                  <span className="tag-chip">
                    {teachResult.ai_source} · {teachResult.model_id}
                  </span>
                </div>

                <div className="bubble nova">
                  <p>{teachResult.peer_response.message}</p>
                </div>

                {teachResult.matched_concepts.length > 0 ? (
                  <div className="tag-row">
                    {teachResult.matched_concepts.map((c) => (
                      <span key={c} className="tag-chip is-green">
                        Concept Verified: {c}
                      </span>
                    ))}
                  </div>
                ) : null}

                {teachResult.mistakes_logged.map((m) => (
                  <p key={m} className="tag-chip is-red">
                    Logged for Dreamer: {m}
                  </p>
                ))}

                {teachResult.passed && teachResult.dreamer_flaw_choice ? (
                  <div className="panel" style={{ background: "#14102c", borderColor: "#c084fc" }}>
                    <p className="eyebrow">Dreamer Picked Your Door 4 Boss</p>
                    <strong style={{ display: "block", marginTop: 4 }}>
                      {teachResult.dreamer_flaw_choice.next_chapter_title}
                    </strong>
                    <p className="muted" style={{ marginTop: 6, fontSize: "0.86rem" }}>
                      {teachResult.dreamer_flaw_choice.reason}
                    </p>
                    <Link
                      className="primary wide"
                      style={{ marginTop: 12 }}
                      href={`/desk/${door4Mission?.chapter_id ?? teachResult.dreamer_flaw_choice.next_chapter_id}`}
                    >
                      Enter Door 4: Correct Alex&apos;s Boss Code -&gt;
                    </Link>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="muted">
                Choose the true rule and explain why it holds. When Alex understands, Dreamer builds your final Boss door!
              </p>
            )}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
