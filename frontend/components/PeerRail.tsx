"use client";

import { useSession } from "@/lib/session";

const SIGNALS = [
  { key: "detection", title: "Found the line", tech: "Step detection" },
  { key: "diagnosis", title: "Named the idea", tech: "Root diagnosis" },
  { key: "verifier", title: "Broke the code", tech: "Verifier proof" },
  { key: "pushback", title: "Kept the reason", tech: "Pushback defense" },
] as const;

export function PeerRail() {
  const { state } = useSession();
  const meter = state.conviction === 0 ? "is-moss" : state.conviction < 60 ? "is-sea" : "is-lamp";
  const stance =
    state.peerStance === "convinced"
      ? "Convinced"
      : state.peerStance === "defensive"
        ? "Defensive"
        : state.peerStance === "skeptical"
          ? "Skeptical"
          : state.peerStance === "stubborn"
            ? "Still sure"
            : "Sure";

  return (
    <aside className="desk-side stack side-sticky">
      <section className="card stack">
        <div className="spread">
          <h2>Alex</h2>
          <span className="pill pill-neutral">{stance}</span>
        </div>
        <div className="spread">
          <span>How sure Alex is</span>
          <strong>{state.conviction}%</strong>
        </div>
        <div className="meter" aria-hidden="true">
          <div className={`meter-fill ${meter}`} style={{ width: `${state.conviction}%` }} />
        </div>
        <p className="peer-msg" aria-live="polite">
          {state.peerMessage}
        </p>
        <p className="muted">Chapter script for this demo. The full product runs this voice on Bedrock.</p>
      </section>
      <section className="card stack">
        <div>
          <h2>Relevance monitor</h2>
          <p className="muted">What in this attempt actually mattered.</p>
        </div>
        {SIGNALS.map((item) => {
          const signal = state.signals[item.key];
          return (
            <div key={item.key} className="signal">
              <div>
                <strong>{item.title}</strong>
                <p className="muted">{item.tech}</p>
                <p>{signal.note}</p>
              </div>
              <span className={`pill pill-${signal.tone}`}>{signal.status}</span>
            </div>
          );
        })}
      </section>
    </aside>
  );
}
