"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  submitPatchMission,
  submitTeachMission,
  submitTraceMission,
  type MissionPractice,
  type PatchMissionResponse,
  type RoadmapMission,
  type RoadmapWeek,
  type TeachMissionResponse,
  type TraceMissionResponse,
  type TraceStepSubmission,
} from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";
import { canEnterMission, missionDestination, missionStory } from "@/lib/quest-story";
import { SignalCrossing, SignalSearch } from "./SignalSearch";

const MAX_TRIES = 5;
const actions = {
  go_left: "Look to the left",
  go_right: "Look to the right",
  found: "Accept this position",
  not_found: "End without a match",
} satisfies Record<TraceStepSubmission["next_action"], string>;

const patchPrompts: Record<string, string> = {
  binary_search: "The scanner needs to check its last number even when both ends point to the same spot.",
  bst_locate: "When a target equals a signpost, the matching leaf is on the left.",
  insertion_sort: "A small number should be able to move all the way to the front of the row.",
  binary_search_first_occurrence: "If a number appears several times, the scanner needs the first copy.",
};

type Answer = TraceMissionResponse | PatchMissionResponse | TeachMissionResponse;
type TraceRow = { left: string; right: string; action: TraceStepSubmission["next_action"] | "" };

export function MissionArena() {
  const params = useSearchParams();
  const { learnerId, roadmap, loading } = usePeerQuest();
  const weekNumber = Number(params.get("week") ?? "1");
  const missionId = params.get("mission") ?? "mission_1_trace";
  const week = roadmap?.weeks.find((item) => item.week_number === weekNumber);
  const mission = week?.missions.find((item) => item.mission_id === missionId);
  const questHref = `/quest?week=${weekNumber}`;

  if ((loading && !roadmap) || (roadmap && roadmap.learner.learner_id !== learnerId)) {
    return <p className="panel">Loading your mission…</p>;
  }

  if (!week || !mission || !canEnterMission(week, mission)) {
    return (
      <div className="panel stack-gap">
        <h1>{mission ? "This door is still sealed" : "We couldn’t find this door"}</h1>
        <Link className="primary" href={questHref}>Back to the story</Link>
      </div>
    );
  }

  if (mission.mission_type === "dreamer_boss") {
    const story = missionStory(week, mission);
    return (
      <div className="panel stack-gap">
        <h1>{story.title}</h1>
        <p>{story.scene}</p>
        <Link className="primary" href={missionDestination(week, mission)}>Enter the final door →</Link>
      </div>
    );
  }

  return <PracticeDoor key={`${learnerId}/${weekNumber}/${missionId}`} week={week} mission={mission} />;
}

function PracticeDoor({ week, mission }: { week: RoadmapWeek; mission: RoadmapMission }) {
  const { learnerId, refreshAll } = usePeerQuest();
  const { trace_puzzle: trace, patch_puzzle: patch, teach_puzzle: teach } = mission;
  const signalPuzzle = week.week_number === 1 && trace?.algorithm === "binary_search" ? trace : null;
  const [result, setResult] = useState<Answer | null>(null);
  const [shownHints, setShownHints] = useState(0);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const submitting = useRef(false);
  const previousAttempt = useRef<{ answer: string; id: string } | null>(null);
  const [rows, setRows] = useState<TraceRow[]>(() => (trace?.steps ?? []).map((_, index) => ({
    left: index === 0 ? "0" : "",
    right: index === 0 ? String((trace?.array.length ?? 1) - 1) : "",
    action: "",
  })));
  const [blockIds, setBlockIds] = useState(() => patch?.blocks.map((block) => block.block_id) ?? []);
  const [condition, setCondition] = useState("");
  const [option, setOption] = useState("");
  const [explanation, setExplanation] = useState("");
  const practice = result?.practice ?? mission.practice;
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (practice?.outcome) reviewHeading.current?.focus();
  }, [practice?.outcome]);
  const triesLeft = MAX_TRIES - (practice?.wrong_attempts ?? 0);
  const story = missionStory(week, mission);
  const questHref = `/quest?week=${week.week_number}`;

  async function submitAnswer(signalSteps?: TraceStepSubmission[]) {
    if (submitting.current || practice?.outcome) return;

    const answer = JSON.stringify(signalSteps ?? [rows, blockIds, condition, option, explanation]);
    if (previousAttempt.current?.answer !== answer) {
      previousAttempt.current = { answer, id: crypto.randomUUID() };
    }
    const request = {
      learner_id: learnerId,
      chapter_id: mission.chapter_id,
      mission_id: mission.mission_id,
      attempt_id: previousAttempt.current.id,
    };
    submitting.current = true;
    setChecking(true);
    setError("");
    try {
      let response: Answer;
      if (trace) {
        response = await submitTraceMission({
          ...request,
          array: trace.array,
          target: trace.target,
          steps: signalSteps ?? rows.map((row) => ({
            left: Number(row.left),
            right: Number(row.right),
            mid: Math.floor((Number(row.left) + Number(row.right)) / 2),
            next_action: row.action as TraceStepSubmission["next_action"],
          })),
        });
      } else if (patch) {
        response = await submitPatchMission({ ...request, ordered_block_ids: blockIds, selected_condition_id: condition });
      } else if (teach) {
        response = await submitTeachMission({ ...request, selected_option_id: option, student_explanation: explanation.trim(), demo_mode: true });
      } else {
        return;
      }
      previousAttempt.current = null;
      setResult(response);
      await refreshAll();
      return response;
    } catch (err) {
      setError(err instanceof Error ? err.message : "The answer couldn’t be checked. Try again.");
    } finally {
      submitting.current = false;
      setChecking(false);
    }
  }

  function checkAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitAnswer();
  }

  function changeRow(index: number, change: Partial<TraceRow>) {
    setRows((current) => current.map((row, i) => i === index ? { ...row, ...change } : row));
  }

  function moveBlock(index: number, direction: number) {
    const next = [...blockIds];
    const neighbor = index + direction;
    [next[index], next[neighbor]] = [next[neighbor], next[index]];
    setBlockIds(next);
  }

  const patchResult = result && "order_correct" in result ? result : null;
  const teachResult = result && "option_correct" in result ? result : null;
  const traceResult = result && "step_results" in result ? result : null;
  const missingAnswer = (trace && rows.some((row) => !row.action || !row.left || !row.right))
    || (patch && !condition)
    || (teach && (!option || explanation.trim().length < 5));

  const feedback = (
    <div className="stack-gap" aria-live="polite">
      {practice?.wrong_attempts ? (
        <p>{triesLeft} {triesLeft === 1 ? "try" : "tries"} left before the walkthrough. You can keep going either way.</p>
      ) : null}
      {practice?.hints.length ? (
        <PracticeHints practice={practice} shown={shownHints} showNext={() => setShownHints((count) => count + 1)} />
      ) : null}
      {error ? <p role="alert" className="tag-chip is-red">{error}</p> : null}
    </div>
  );

  return (
    <div className="stack-gap">
      <header className="spread">
        <div>
          <p className="quest-kicker">Door {mission.mission_number} of {week.missions.length}</p>
          <h1 className="journey-title">{story.title}</h1>
          {!practice?.outcome ? (
            <div className="mission-story">
              <p className="muted">{story.scene}</p>
              {!signalPuzzle ? <p className="muted">{story.application}</p> : null}
            </div>
          ) : null}
        </div>
        <Link className="ghost" href={questHref}>Back to the story</Link>
      </header>

      {practice?.outcome ? (
        <section className="panel stack-gap practice-review" aria-live="polite">
          <h2 tabIndex={-1} ref={reviewHeading}>
            {signalPuzzle && practice.outcome === "solved" ? "The route lights up" : practice.outcome === "solved" ? "You solved it!" : "Let’s walk through it together"}
          </h2>
          {signalPuzzle && practice.outcome === "solved" ? (
            <SignalCrossing powered />
          ) : (
            <p>{practice.outcome === "solved"
              ? "Here’s one way to solve this puzzle."
              : "Five tries are enough for this door. Read the sample solution, then keep going with Alex."}</p>
          )}
          {signalPuzzle && practice.outcome === "solved" ? (
            <details className="stack-gap">
              <summary>See how binary search found the signal</summary>
              <ol className="recommend-list">
                {practice.solution.map((line) => <li key={line}>{line}</li>)}
              </ol>
            </details>
          ) : (
            <>
              <h3>Sample solution</h3>
              <div className="stack-gap">
                {practice.solution.map((line) => <p key={line}>{line}</p>)}
              </div>
            </>
          )}
          <Link className="primary" href={`${questHref}&after=${mission.mission_number}`}>Continue the story →</Link>
        </section>
      ) : signalPuzzle ? (
        <SignalSearch
          puzzle={signalPuzzle}
          checking={checking}
          onAttempt={submitAnswer}
          feedback={feedback}
        />
      ) : (
        <form className="panel stack-gap mission-practice" onSubmit={checkAnswer}>
          <fieldset className="stack-gap" disabled={checking}>
            <legend>{trace ? "Follow the search" : patch ? "Repair the code" : "Explain the rule to Alex"}</legend>
            {trace ? (
              <>
                <p>Read the middle number and choose where to look. Use that choice to set the ends of the next range.</p>
                <div className="array-chips" aria-label={`Search for ${trace.target}`}>
                  {trace.array.map((value, index) => (
                    <div key={index} className="array-cell"><small>Position {index}</small><strong>{value}</strong></div>
                  ))}
                </div>
                <p><strong>Target: {trace.target}</strong> · The first range is filled in for you.</p>
                <details>
                  <summary>See the search code</summary>
                  <pre className="code-block-pre">{trace.code_lines.join("\n")}</pre>
                </details>
                {rows.map((row, index) => {
                  const midpoint = row.left && row.right ? Math.floor((Number(row.left) + Number(row.right)) / 2) : null;
                  const feedback = traceResult?.step_results[index];
                  return (
                    <fieldset key={index} className="panel trace-practice-step">
                      <legend>Step {index + 1}</legend>
                      <label>Left end<input className="trace-input" type="number" min={0} max={trace.array.length - 1} readOnly={index === 0} value={row.left} onChange={(event) => changeRow(index, { left: event.target.value })} required /></label>
                      <label>Right end<input className="trace-input" type="number" min={0} max={trace.array.length - 1} readOnly={index === 0} value={row.right} onChange={(event) => changeRow(index, { right: event.target.value })} required /></label>
                      <span>Middle <strong>{midpoint === null ? "—" : `position ${midpoint} · value ${trace.array[midpoint]}`}</strong></span>
                      <label>What happens next?
                        <select className="boss-select" value={row.action} onChange={(event) => changeRow(index, { action: event.target.value as TraceRow["action"] })} required>
                          <option value="">Choose an action</option>
                          {Object.entries(actions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </label>
                      {feedback ? <span className={`tag-chip ${feedback.correct ? "is-green" : "is-amber"}`}>{feedback.correct ? "This step is right" : "Try this step again"}</span> : null}
                    </fieldset>
                  );
                })}
              </>
            ) : null}

            {patch ? (
              <>
                <p>{patchPrompts[patch.algorithm] ?? patch.prompt}</p>
                <p>Put the code in the order it runs. Start with the setup and leave the result until the end.</p>
                <ol className="block-sorter">
                  {blockIds.map((id, index) => (
                    <li key={id} className="sort-block">
                      <pre>{index + 1}. {patch.blocks.find((block) => block.block_id === id)?.code}</pre>
                      <div className="sort-actions">
                        <button type="button" className="chip-btn" disabled={index === 0} aria-label={`Move block ${index + 1} up`} onClick={() => moveBlock(index, -1)}>Up</button>
                        <button type="button" className="chip-btn" disabled={index === blockIds.length - 1} aria-label={`Move block ${index + 1} down`} onClick={() => moveBlock(index, 1)}>Down</button>
                      </div>
                    </li>
                  ))}
                </ol>
                <fieldset className="stack-gap">
                  <legend>Which line makes the code work?</legend>
                  {patch.condition_options.map((item) => (
                    <label className="practice-choice" key={item.condition_id}>
                      <input type="radio" name="condition" checked={condition === item.condition_id} onChange={() => setCondition(item.condition_id)} />
                      <code>{item.code}</code>
                    </label>
                  ))}
                </fieldset>
                <details>
                  <summary>See the cases the code needs to handle</summary>
                  <ul>{patch.test_case_descriptions.map((item) => <li key={item}>{item}</li>)}</ul>
                </details>
                {patchResult ? <p>{patchResult.order_correct ? "Your block order is right." : "Recheck the block order."} {patchResult.condition_correct ? "You chose the right line." : "Try a different line for the tricky case."}</p> : null}
              </>
            ) : null}

            {teach ? (
              <>
                <p>{teach.alex_question}</p>
                <fieldset className="stack-gap">
                  <legend>Which rule would you teach Alex?</legend>
                  {teach.options.map((item) => (
                    <label className="practice-choice" key={item.option_id}>
                      <input type="radio" name="rule" checked={option === item.option_id} onChange={() => setOption(item.option_id)} />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </fieldset>
                <label className="upload-field">
                  Explain in your own words. One or two sentences is enough.
                  <textarea className="upload-input" rows={3} required minLength={5} maxLength={600} value={explanation} onChange={(event) => setExplanation(event.target.value)} placeholder="This rule works because… For example…" />
                </label>
                {teachResult ? <p>{teachResult.option_correct
                  ? "You picked the right rule. Try explaining what happens in a small example."
                  : "Try a different rule. Think about what it does in the smallest case."}</p> : null}
              </>
            ) : null}
          </fieldset>

          {feedback}
          <button type="submit" className="primary" disabled={checking || Boolean(missingAnswer)}>
            {checking ? "Checking…" : "Check my answer"}
          </button>
        </form>
      )}
    </div>
  );
}

function PracticeHints({ practice, shown, showNext }: { practice: MissionPractice; shown: number; showNext: () => void }) {
  return (
    <div className="stack-gap">
      {shown > 0 ? <ol className="recommend-list">{practice.hints.slice(0, shown).map((hint) => <li key={hint}>{hint}</li>)}</ol> : null}
      {shown < practice.hints.length ? (
        <button type="button" className="chip-btn" onClick={showNext}>{shown ? "Show another hint" : "Show a hint"}</button>
      ) : null}
    </div>
  );
}
