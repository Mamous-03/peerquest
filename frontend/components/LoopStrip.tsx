"use client";

import { useSession } from "@/lib/session";

const STEPS = [
  { n: 1, label: "Challenge" },
  { n: 2, label: "Pin" },
  { n: 3, label: "Verify" },
  { n: 4, label: "Pushback" },
  { n: 5, label: "Dream" },
];

export function LoopStrip() {
  const { state } = useSession();
  const slipped = state.pushbackAction !== null && state.pushbackAction !== "hold_firm";
  return (
    <div className="loop-pills" aria-label="Learning loop">
      {STEPS.map((step) => {
        let className = "loop-pill";
        if (step.n < state.stepStage) className += " is-done";
        else if (step.n === state.stepStage) className += slipped ? " is-warn" : " is-now";
        return (
          <span key={step.n} className={className}>
            {step.n}. {step.label}
          </span>
        );
      })}
    </div>
  );
}
