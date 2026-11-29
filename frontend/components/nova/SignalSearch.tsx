"use client";

import { useState, type ReactNode } from "react";
import type { TracePuzzle, TraceStepSubmission } from "@/lib/api";

type SearchAction = TraceStepSubmission["next_action"];

const choices = [
  { action: "go_left", label: "Keep the lower numbers" },
  { action: "go_right", label: "Keep the higher numbers" },
  { action: "found", label: "Send power to this beacon" },
  { action: "not_found", label: "Report no signal" },
] satisfies { action: SearchAction; label: string }[];

export function SignalCrossing({ powered = false }: { powered?: boolean }) {
  return (
    <div className={powered ? "signal-crossing is-powered" : "signal-crossing"}>
      <div className="signal-crossing-lights" aria-hidden="true"><span /><span /><span /><span /></div>
      <p>{powered
        ? "The scanner sends a pulse through the floor. Lights blink on across the gap, and the vault door rolls open."
        : "The crossing ahead is dark. The vault door is sealed."}</p>
    </div>
  );
}

export function SignalSearch({ puzzle, checking, onAttempt, feedback }: {
  puzzle: TracePuzzle;
  checking: boolean;
  onAttempt: (steps: TraceStepSubmission[]) => Promise<unknown>;
  feedback: ReactNode;
}) {
  const [checkedFirst, setCheckedFirst] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [steps, setSteps] = useState<TraceStepSubmission[]>([]);
  const [notice, setNotice] = useState("");

  const previous = steps.at(-1);
  const left = previous?.next_action === "go_right" ? previous.mid + 1 : previous?.left ?? 0;
  const right = previous?.next_action === "go_left" ? previous.mid - 1 : previous?.right ?? puzzle.array.length - 1;
  const mid = Math.floor((left + right) / 2);
  const reading = puzzle.array[mid];
  const remaining = right - left + 1;
  const target = puzzle.target;

  async function choose(action: SearchAction) {
    if (checking) return;
    const step = { left, right, mid, next_action: action };
    const next = [...steps, step];
    const expected = reading === target ? "found"
      : remaining === 1 ? "not_found"
      : reading < target ? "go_right" : "go_left";

    if (action !== expected) {
      const response = await onAttempt(next);
      if (response) {
        setNotice("The scanner chirps. “That move would lose the signal,” says Alex. “Compare the numbers and try again.”");
      }
      return;
    }

    if (action === "found" || action === "not_found"
      || (action === "go_left" && mid === left)) {
      await onAttempt(next);
      return;
    }

    const discarded = action === "go_left" ? right - mid + 1 : mid - left + 1;
    setNotice(`${discarded} ${discarded === 1 ? "beacon goes" : "beacons go"} dark as the scanner rules ${discarded === 1 ? "it" : "them"} out.`);
    setSteps(next);
  }

  return (
    <section className="panel stack-gap signal-search" aria-labelledby="signal-search-title">
      <div className="spread">
        <h2 id="signal-search-title">Emergency beacon panel</h2>
        <span className="tag-chip">Signal {target}</span>
      </div>
      <SignalCrossing />
      <ol className="signal-beacons" aria-label="Beacons in number order">
        {puzzle.array.map((number, index) => {
          const status = scanning && (index < left || index > right) ? "ruled-out"
            : scanning && index === mid ? "scanning"
            : checkedFirst && !scanning && index === 0 ? "checked" : "waiting";
          return (
            <li key={index} data-status={status}>
              <strong>{number}</strong>
              <small>{status === "ruled-out" ? "Ruled out" : status === "scanning" ? "Scanning" : status === "checked" ? "Checked" : "Beacon"}</small>
            </li>
          );
        })}
      </ol>

      {!scanning ? (
        <div className="stack-gap">
          <p>“The receiver is tuned to beacon {target},” says Alex. “We can check from the first light, or use the order of the numbers to rule out several at once. It’s how a warehouse can find one part among thousands.”</p>
          {checkedFirst ? (
            <p role="status">Beacon {puzzle.array[0]} is too low. Checking one by one leaves {puzzle.array.length - 1} more. A middle check can rule out a whole part of the row.</p>
          ) : null}
          <div className="row">
            {!checkedFirst ? <button type="button" className="chip-btn" onClick={() => setCheckedFirst(true)}>Try the first beacon</button> : null}
            <button type="button" className="primary" onClick={() => setScanning(true)}>Scan the middle beacon</button>
          </div>
        </div>
      ) : (
        <div className="stack-gap">
          {steps.length === 0 ? <p>“This is binary search,” says Alex. “Check the middle, then use the reading to choose which part can still hold the signal.”</p> : null}
          {notice ? <p role="status">{notice}</p> : null}
          <p><strong>The scanner reads {reading}.</strong> {remaining === 1 ? "This is the last beacon in range. Does it match the signal?" : `The receiver needs ${target}. What should the scanner do?`}</p>
          <div className="row">
            {choices.filter(({ action }) => remaining === 1 ? action === "found" || action === "not_found" : action !== "not_found")
              .map(({ action, label }) => (
                <button key={action} type="button" className="chip-btn" disabled={checking} onClick={() => void choose(action)}>{label}</button>
              ))}
          </div>
          {feedback}
        </div>
      )}
    </section>
  );
}
