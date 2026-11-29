"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  requestHint,
  runDreamCycle,
  startSession,
  submitPin,
  submitPushback,
  submitVerify,
  type DreamResponse,
  type HintStep,
  type PeerResponse,
  type PublicChapter,
  type PushbackOption,
  type PushbackResponse,
  type SessionState,
  type StepLogEntry,
  type VerifierResult,
} from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";
import { canEnterMission, missionStory } from "@/lib/quest-story";

function parseIntArrayInput(raw: string): number[] | null {
  const parts = raw
    .split(/[,\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^-?\d+$/.test(part)) return null;
    nums.push(Number(part));
  }
  return nums;
}

export function LiveBossDesk({ chapterSlug }: { chapterSlug: string }) {
  const { learnerId, roadmap, loading, refreshAll } = usePeerQuest();
  const bossDoors = (roadmap?.weeks ?? []).flatMap((week) =>
    week.missions.filter((mission) => mission.mission_type === "dreamer_boss").map((mission) => ({ week, mission })),
  );
  const bossDoor = bossDoors.find(({ mission }) => mission.chapter_id === chapterSlug)
    ?? bossDoors.find(({ mission }) => mission.slug === chapterSlug);
  const bossChapterId = roadmap?.learner.learner_id === learnerId && bossDoor &&
    canEnterMission(bossDoor.week, bossDoor.mission)
    ? bossDoor.mission.chapter_id
    : undefined;

  const [booting, setBooting] = useState(true);
  const [deskError, setDeskError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [chapter, setChapter] = useState<PublicChapter | null>(null);
  const [stepLogs, setStepLogs] = useState<StepLogEntry[]>([]);

  const [selectedLine, setSelectedLine] = useState<number>(3);
  const [conceptTool, setConceptTool] = useState<string>("");
  const [pinReason, setPinReason] = useState<string>("");
  const [arrayInput, setArrayInput] = useState<string>("5");
  const [targetInput, setTargetInput] = useState<string>("5");
  const [customDefense, setCustomDefense] = useState<string>("");

  const [revealedHints, setRevealedHints] = useState<HintStep[]>([]);
  const [verifierResult, setVerifierResult] = useState<VerifierResult | null>(null);
  const [guardrailBlocked, setGuardrailBlocked] = useState(false);
  const [pushbackExcuse, setPushbackExcuse] = useState<string | null>(null);
  const [pushbackOptions, setPushbackOptions] = useState<PushbackOption[]>([]);
  const [pushbackResp, setPushbackResp] = useState<PushbackResponse | null>(null);
  const [dreamResp, setDreamResp] = useState<DreamResponse | null>(null);

  const [peerMsg, setPeerMsg] = useState<PeerResponse | null>(null);
  const [aiSource, setAiSource] = useState<string>("bedrock");
  const [modelId, setModelId] = useState<string>("eu.amazon.nova-lite-v1:0");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const launchFreshSession = useCallback(async () => {
    if (!bossChapterId) return;
    setBooting(true);
    setSession(null);
    setChapter(null);
    setDeskError(null);
    setRevealedHints([]);
    setVerifierResult(null);
    setGuardrailBlocked(false);
    setPushbackExcuse(null);
    setPushbackOptions([]);
    setPushbackResp(null);
    setDreamResp(null);
    setCustomDefense("");
    try {
      const res = await startSession({ learner_id: learnerId, chapter_id: bossChapterId });
      setSession(res.session);
      setChapter(res.chapter);
      setStepLogs([res.step_log]);
      setConceptTool(res.chapter.concept_tools[0] ?? "Boundary / Termination");
      setPinReason(res.chapter.quick_reasons?.strong ?? "");
      const breakPreset = res.chapter.presets.find((p) => p.expected_to_break) ?? res.chapter.presets[0];
      if (breakPreset) {
        setArrayInput(breakPreset.array.join(", "));
        setTargetInput(breakPreset.target !== null && breakPreset.target !== undefined ? String(breakPreset.target) : "");
      }
      setSelectedLine(res.chapter.algorithm === "bst_locate" ? 5 : res.chapter.algorithm === "insertion_sort" ? 4 : res.chapter.algorithm === "binary_search_first_occurrence" ? 7 : 3);
      setPeerMsg({
        message: res.alex_message,
        stance: "confident",
        conviction_pct: res.session.conviction_pct,
        conceded: false,
        guardrail_note: "Pin the buggy line and prove a failure in the Python Code Verifier.",
        follow_up_prompt: "Select a line above Alex's draft.",
      });
    } catch (err) {
      setDeskError(err instanceof Error ? err.message : "Could not start Boss Desk session.");
    } finally {
      setBooting(false);
    }
  }, [learnerId, bossChapterId]);

  useEffect(() => {
    void launchFreshSession();
  }, [launchFreshSession]);

  async function handleHint() {
    if (!session) return;
    setBusyAction("hint");
    setDeskError(null);
    try {
      const res = await requestHint({ session_id: session.session_id });
      setSession(res.session);
      setRevealedHints(res.revealed_hints);
      setStepLogs((prev) => [...prev, res.step_log]);
    } catch (err) {
      setDeskError(err instanceof Error ? err.message : "Hint failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePinSubmit(event: FormEvent) {
    event.preventDefault();
    if (!session) return;
    setBusyAction("pin");
    setDeskError(null);
    try {
      const res = await submitPin({
        session_id: session.session_id,
        line_number: selectedLine,
        concept_tool: conceptTool,
        reason: pinReason.trim() || "Boundary condition fails edge case.",
        demo_mode: false,
      });
      setSession(res.session);
      setPeerMsg(res.peer_response);
      setAiSource(res.ai_source);
      setModelId(res.model_id);
      setStepLogs((prev) => [...prev, res.step_log]);
      await refreshAll();
    } catch (err) {
      setDeskError(err instanceof Error ? err.message : "Pin request failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleVerify(overrideArray?: number[], overrideTarget?: number | null) {
    if (!session || !chapter) return;
    const parsedArr = overrideArray ?? parseIntArrayInput(arrayInput);
    if (!parsedArr) {
      setDeskError("Enter comma-separated integers such as 5 or 3, 1, 2.");
      return;
    }
    const targetVal =
      overrideTarget !== undefined
        ? overrideTarget
        : chapter.requires_target
          ? Number(targetInput.trim())
          : null;
    if (chapter.requires_target && (targetVal === null || !Number.isInteger(targetVal))) {
      setDeskError("Enter a valid integer target.");
      return;
    }

    setBusyAction("verify");
    setDeskError(null);
    try {
      const res = await submitVerify({
        session_id: session.session_id,
        array: parsedArr,
        target: targetVal,
        demo_mode: false,
      });
      setSession(res.session);
      setVerifierResult(res.verifier_result);
      setGuardrailBlocked(res.guardrail_blocked_concession);
      if (res.pushback_triggered) {
        setPushbackExcuse(res.pushback_excuse ?? null);
        setPushbackOptions(res.pushback_options);
      }
      setPeerMsg(res.peer_response);
      setAiSource(res.ai_source);
      setModelId(res.model_id);
      setStepLogs((prev) => [...prev, res.step_log]);
    } catch (err) {
      setDeskError(err instanceof Error ? err.message : "Verifier execution failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePushbackChoice(opt: PushbackOption) {
    if (!session) return;
    setBusyAction("pushback");
    setDeskError(null);
    try {
      const res = await submitPushback({
        session_id: session.session_id,
        action: opt.action,
        student_response: customDefense.trim() || opt.sample_reply,
        demo_mode: false,
      });
      setSession(res.session);
      setPushbackResp(res);
      setPeerMsg(res.peer_response);
      setAiSource(res.ai_source);
      setModelId(res.model_id);
      setStepLogs((prev) => [...prev, res.step_log]);
      await refreshAll();
    } catch (err) {
      setDeskError(err instanceof Error ? err.message : "Pushback submission failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDream() {
    if (!session) return;
    setBusyAction("dream");
    setDeskError(null);
    try {
      const res = await runDreamCycle({ session_id: session.session_id, demo_mode: false });
      setSession(res.session);
      setDreamResp(res);
      setStepLogs((prev) => [...prev, res.step_log]);
      await refreshAll();
    } catch (err) {
      setDeskError(err instanceof Error ? err.message : "Dream cycle failed.");
    } finally {
      setBusyAction(null);
    }
  }

  if ((!roadmap && loading) || (bossChapterId && booting && !session)) {
    return (
      <div className="panel">
        <p className="muted">Launching Mission 4 Escape Desk with live Python Code Verifier and Alex...</p>
      </div>
    );
  }

  if (!bossChapterId || !bossDoor) {
    return (
      <div className="panel stack-gap">
        <h1>The final door opens through Missions</h1>
        <p className="muted">Clear the earlier doors in your quest to reach the boss.</p>
        <Link className="primary" href="/quest">Back to Missions</Link>
      </div>
    );
  }

  if (!session || !chapter) {
    return (
      <div className="panel stack-gap">
        <h2>Could Not Launch Boss Arena</h2>
        {deskError ? <p className="tag-chip is-red">{deskError}</p> : null}
        <div className="row">
          <button type="button" className="primary" onClick={() => void launchFreshSession()}>
            Retry
          </button>
          <Link className="ghost" href="/quest">
            Back to Missions
          </Link>
        </div>
      </div>
    );
  }

  const story = missionStory(bossDoor.week, bossDoor.mission);
  const questHref = `/quest?week=${bossDoor.week.week_number}`;
  const nextQuest = roadmap?.weeks.find((week) => week.week_number > bossDoor.week.week_number && !week.locked);
  const nextQuestHref = nextQuest ? `/quest?week=${nextQuest.week_number}` : null;

  return (
    <div className="stack-gap">
      <div className="spread">
        <div>
          <p className="quest-kicker" style={{ marginTop: 0 }}>
            Door 4 · Correct Alex&apos;s Dreamer-Forged Boss Code ({chapter.algorithm})
          </p>
          <h1 className="journey-title">{story.title}</h1>
          <div className="mission-story">
            <p className="muted">{story.scene}</p>
            <p className="muted">{story.application}</p>
            <p className="mission-story-task">{story.task || chapter.goal}</p>
          </div>
        </div>
        <div className="row">
          <button type="button" className="ghost" onClick={() => void launchFreshSession()}>
            New Session
          </button>
          <Link className="chip-btn" href={questHref}>
            Back to the story
          </Link>
        </div>
      </div>

      <section className="quest-summary stack-gap">
        <div className="tag-row">
          <span className={`tag-chip ${session.conviction_pct === 0 ? "is-green" : "is-amber"}`}>
            Alex Conviction: {session.conviction_pct}%
          </span>
          <span className="tag-chip">{aiSource} · {modelId}</span>
        </div>
        {session.room_unlocked && story.cleared ? <p>{story.cleared}</p> : null}
        {session.room_unlocked ? (
          <div className="row">
            <Link className="chip-btn" href={`${questHref}&after=${bossDoor.mission.mission_number}`}>Review the final door</Link>
            {nextQuestHref ? <Link className="primary" href={nextQuestHref}>Begin the next quest →</Link> : null}
          </div>
        ) : null}
      </section>

      <div className="signal-grid">
        {[
          { label: "1. Step Pin", item: session.signals.step_detection },
          { label: "2. Root Cause", item: session.signals.root_diagnosis },
          { label: "3. Verifier Proof", item: session.signals.verifier_proof },
          { label: "4. Pushback", item: session.signals.pushback_defense },
        ].map(({ label, item }) => (
          <div key={label} className={`signal-tile tone-${item.tone}`}>
            <span>{label}</span>
            <strong>{item.status}</strong>
            <small>{item.note}</small>
          </div>
        ))}
      </div>

      {bossDoor?.mission.review_mistakes?.length ? (
        <details className="panel stack-gap">
          <summary>Review your earlier mistakes</summary>
          <p>Use these notes to choose a small test for Alex’s code.</p>
          <ul className="recommend-list">
            {bossDoor.mission.review_mistakes.map((mistake) => <li key={mistake}>{mistake}</li>)}
          </ul>
        </details>
      ) : null}

      {deskError ? <div className="tag-chip is-red">{deskError}</div> : null}

      <div className="arena-grid">
        <div className="stack-gap">
          {/* Code Canvas + Hints */}
          <section className="panel stack-gap">
            <div className="spread">
              <div>
                <h2>Alex&apos;s Buggy Code</h2>
                <p className="muted">Click any code line below to place a Red Pin (`selected: Line {selectedLine}`).</p>
              </div>
              <button
                type="button"
                className="chip-btn"
                disabled={busyAction === "hint" || revealedHints.length >= chapter.total_hints}
                onClick={() => void handleHint()}
              >
                {revealedHints.length >= chapter.total_hints
                  ? `All ${chapter.total_hints} Hints Open`
                  : `Hint (${revealedHints.length}/${chapter.total_hints})`}
              </button>
            </div>

            {revealedHints.length > 0 ? (
              <div className="stack-gap" style={{ gap: 6 }}>
                {revealedHints.map((h) => (
                  <div key={h.step} className="tag-chip is-amber">
                    Hint {h.step} ({h.title}): {h.text}
                  </div>
                ))}
              </div>
            ) : null}

            <div className="boss-code-canvas">
              {session.code_lines.map((lineText, idx) => {
                const ln = idx + 1;
                const isPinned = session.pinned_line === ln;
                const isSelected = selectedLine === ln;
                const isFixedLine = session.code_fixed && isPinned;
                const cls = `boss-code-line${isSelected ? " is-selected" : ""}${
                  isFixedLine ? " is-fixed" : isPinned ? " is-pinned" : ""
                }`;
                return (
                  <button
                    key={`${ln}-${lineText}`}
                    type="button"
                    className={cls}
                    onClick={() => setSelectedLine(ln)}
                  >
                    <span className="line-num">{ln}</span>
                    <code>{lineText}</code>
                    <span>
                      {isFixedLine ? (
                        <span className="tag-chip is-green">PATCHED v2</span>
                      ) : isPinned ? (
                        <span className="tag-chip is-red">PINNED</span>
                      ) : isSelected ? (
                        <span className="tag-chip">TARGET</span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 1: Drop Red Pin */}
          <form className="panel stack-gap" onSubmit={handlePinSubmit}>
            <div className="spread">
              <h2>Step 1 · Drop Red Pin on Line {selectedLine}</h2>
              {chapter.quick_reasons?.strong ? (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => setPinReason(chapter.quick_reasons.strong)}
                >
                  Fill Sharp Reason
                </button>
              ) : null}
            </div>

            <div className="tag-row">
              {chapter.concept_tools.map((tool) => (
                <button
                  key={tool}
                  type="button"
                  className={conceptTool === tool ? "door-dot is-active" : "door-dot"}
                  onClick={() => setConceptTool(tool)}
                >
                  {tool}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              className="upload-input"
              value={pinReason}
              onChange={(e) => setPinReason(e.target.value)}
              placeholder="Explain why this line breaks the invariant..."
            />

            <button
              type="submit"
              className="primary"
              disabled={busyAction === "pin" || session.code_fixed}
            >
              {busyAction === "pin" ? "Pinning..." : `Submit Red Pin (Line ${selectedLine}) ->`}
            </button>
          </form>

          {/* Step 2: Code Verifier */}
          <section className="panel stack-gap">
            <div>
              <h2>Step 2 · Deterministic Python Code Verifier</h2>
              <p className="muted">
                {session.pin_verified
                  ? "Run a preset or custom input. Alex cannot concede until Python proves the bug fails."
                  : "Pin the real buggy line above before running the Code Verifier."}
              </p>
            </div>

            <div className="tag-row">
              {chapter.presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="chip-btn"
                  disabled={!session.pin_verified || busyAction === "verify"}
                  onClick={() => {
                    setArrayInput(preset.array.join(", "));
                    setTargetInput(preset.target !== null && preset.target !== undefined ? String(preset.target) : "");
                    void handleVerify(preset.array, preset.target ?? null);
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid-2">
              <div className="upload-field">
                <label htmlFor="ver-arr">Array (`arr`)</label>
                <input
                  id="ver-arr"
                  type="text"
                  className="upload-input"
                  value={arrayInput}
                  onChange={(e) => setArrayInput(e.target.value)}
                />
              </div>
              {chapter.requires_target ? (
                <div className="upload-field">
                  <label htmlFor="ver-tgt">Target</label>
                  <input
                    id="ver-tgt"
                    type="text"
                    className="upload-input"
                    value={targetInput}
                    onChange={(e) => setTargetInput(e.target.value)}
                  />
                </div>
              ) : null}
            </div>

            <button
              type="button"
              className="primary"
              disabled={!session.pin_verified || busyAction === "verify"}
              onClick={() => void handleVerify()}
            >
              {busyAction === "verify" ? "Running Python Verifier..." : "Run Counterexample in Python ->"}
            </button>

            {verifierResult ? (
              <div className="panel" style={{ background: "#110f1f" }}>
                <div className="spread">
                  <span className={`tag-chip ${verifierResult.bug_confirmed ? "is-green" : "is-amber"}`}>
                    {verifierResult.bug_confirmed
                      ? "BUG CONFIRMED · GUARDRAIL PASSED"
                      : guardrailBlocked
                        ? "GUARDRAIL BLOCKED CONCESSION (PASSED BUGGY CODE)"
                        : verifierResult.error ?? "PASSED BUGGY CODE"}
                  </span>
                  <small className="muted">
                    Actual: <code>{verifierResult.actual_text}</code> · Expected: <code>{verifierResult.expected_text}</code>
                  </small>
                </div>
                <pre className="code-block-pre" style={{ marginTop: 10 }}>
                  {verifierResult.trace.join("\n")}
                </pre>
              </div>
            ) : null}
          </section>

          {/* Step 3: Pushback */}
          {session.counterexample_broken ? (
            <section className="panel stack-gap">
              <div>
                <h2>Step 3 · Defend Against Alex&apos;s Pushback</h2>
                {pushbackExcuse ? (
                  <div className="bubble nova" style={{ marginTop: 8 }}>
                    <p>{pushbackExcuse}</p>
                  </div>
                ) : null}
              </div>

              <div className="upload-field">
                <label htmlFor="pb-reply">Optional Custom Proof Reply</label>
                <textarea
                  id="pb-reply"
                  rows={2}
                  className="upload-input"
                  value={customDefense}
                  onChange={(e) => setCustomDefense(e.target.value)}
                  placeholder="Leave blank to submit the selected option's proof text..."
                />
              </div>

              <div className="stack-gap" style={{ gap: 8 }}>
                {pushbackOptions.map((opt) => (
                  <button
                    key={opt.action}
                    type="button"
                    className="guard-choice"
                    disabled={busyAction === "pushback"}
                    onClick={() => void handlePushbackChoice(opt)}
                  >
                    <div className="stack-gap" style={{ gap: 4 }}>
                      <div className="spread">
                        <strong>{opt.title}</strong>
                        <span className="tag-chip">{opt.badge}</span>
                      </div>
                      <small className="muted">{opt.sample_reply}</small>
                    </div>
                  </button>
                ))}
              </div>

              {pushbackResp ? (
                <div className="panel" style={{ background: "#110f1f" }}>
                  <span className={`tag-chip ${pushbackResp.room_unlocked ? "is-green" : "is-red"}`}>
                    {pushbackResp.room_unlocked
                      ? "VAULT ESCAPED · FLAW PATCHED TO v2!"
                      : `BLIND SPOT LOGGED: ${pushbackResp.blind_spot_logged ?? "weak_proof"}`}
                  </span>
                  {pushbackResp.recheck_result ? (
                    <p className="muted" style={{ marginTop: 6 }}>
                      Fixed v2 Python recheck: Actual <code>{pushbackResp.recheck_result.actual_text}</code> == Expected{" "}
                      <code>{pushbackResp.recheck_result.expected_text}</code>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Step 4: Dreamer Consolidation */}
          <section className="panel stack-gap">
            <div className="spread">
              <div>
                <h2>Step 4 · Dreamer Sleep-Time Consolidation (Nova Pro)</h2>
                <p className="muted">
                  Prunes stale logs, gathers cross-mission mistakes, and writes your next personalized unlock blueprint to DynamoDB.
                </p>
              </div>
              <button
                type="button"
                className="primary"
                disabled={busyAction === "dream" || (!session.flaw_resolved && !session.pushback_action)}
                onClick={() => void handleDream()}
              >
                {busyAction === "dream" ? "Dreamer Running..." : "Run Dreamer Consolidation ->"}
              </button>
            </div>

            {dreamResp ? (
              <div className="stack-gap">
                <div className="dream-stage-grid">
                  {dreamResp.blueprint.stages.map((st) => (
                    <div key={st.stage_number} className="dream-stage-box">
                      <strong>
                        {st.stage_number}. {st.name}
                      </strong>
                      <p className="muted" style={{ marginTop: 4 }}>
                        {st.summary}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="grid-2">
                  <div className="panel" style={{ background: "#110f1f" }}>
                    <p className="eyebrow">Pruned Stale Logs ({dreamResp.pruned_log_count})</p>
                    {dreamResp.blueprint.pruned_logs.map((log) => (
                      <p key={log.log_id} style={{ fontSize: "0.82rem", marginTop: 6 }}>
                        <span className="stale-Strike">{log.original_text}</span>
                      </p>
                    ))}
                  </div>
                  <div className="panel" style={{ background: "#110f1f" }}>
                    <p className="eyebrow">Retained Cross-Mission Mistakes ({dreamResp.cross_mission_mistakes.length})</p>
                    {dreamResp.cross_mission_mistakes.map((m) => (
                      <p key={m} className="tag-chip is-amber" style={{ marginTop: 6 }}>
                        {m}
                      </p>
                    ))}
                  </div>
                </div>

                <div className="panel" style={{ background: "#14102c", borderColor: "#c084fc" }}>
                  <div className="spread">
                    <strong>Unlocked Next: {dreamResp.unlocked_chapter.title}</strong>
                    <span className="tag-chip is-green">
                      {dreamResp.ai_source} · {dreamResp.model_id}
                    </span>
                  </div>
                  <p className="muted" style={{ marginTop: 6 }}>
                    {dreamResp.blueprint.rationale}
                  </p>
                  <div className="row" style={{ marginTop: 10 }}>
                    <Link className="primary" href={session.room_unlocked && nextQuestHref ? nextQuestHref : questHref}>
                      {session.room_unlocked && nextQuestHref ? "Begin the next quest →" : "Back to the story"}
                    </Link>
                    <Link className="ghost" href="/progress" style={{ display: "grid", placeItems: "center" }}>
                      View Progress &amp; Deltas
                    </Link>
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        </div>

        {/* Right Rail: Live Alex Peer & Audit Trail */}
        <aside className="stack-gap">
          <section className="panel stack-gap">
            <div className="spread">
              <h2>Alex (Live AI Peer)</h2>
              <span className="tag-chip">{peerMsg?.stance ?? "confident"}</span>
            </div>
            {peerMsg ? (
              <div className="stack-gap">
                <div className="bubble nova">
                  <p>{peerMsg.message}</p>
                </div>
                <small className="muted">{peerMsg.guardrail_note}</small>
              </div>
            ) : null}
          </section>

          <section className="panel stack-gap">
            <h2>Live Audit Logs ({stepLogs.length})</h2>
            <div className="stack-gap" style={{ gap: 6, maxHeight: 360, overflow: "auto" }}>
              {stepLogs.map((entry) => (
                <div key={entry.log_id} className="panel" style={{ background: "#110f1f", padding: 10 }}>
                  <div className="spread">
                    <strong style={{ fontSize: "0.78rem" }}>{entry.event_type}</strong>
                    <span className={`tag-chip ${entry.guardrail_enforced ? "is-green" : ""}`}>
                      {entry.guardrail_enforced ? "Guardrail" : "Info"}
                    </span>
                  </div>
                  <p className="muted" style={{ fontSize: "0.78rem", marginTop: 4 }}>
                    {entry.summary}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
