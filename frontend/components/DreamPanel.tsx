"use client";

import Link from "next/link";
import { useEffect } from "react";
import { getChapter } from "@/lib/content";
import { useSession } from "@/lib/session";

const STAGES = ["Orient", "Gather signal", "Prune contradictions", "Next room"];

export function DreamPanel() {
  const { state, dispatch, learner } = useSession();
  const dream = state.dream;
  const unlocked = dream.unlockedSlug ? getChapter(dream.unlockedSlug) : null;

  useEffect(() => {
    if (dream.status !== "running") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      dispatch({ type: "dreamFinishNow" });
      return;
    }
    const id = window.setTimeout(() => dispatch({ type: "dreamTick" }), 700);
    return () => window.clearTimeout(id);
  }, [dream.status, dream.stageIndex, dispatch]);

  return (
    <div className="stack">
      <section className="card stack">
        <div className="spread">
          <div>
            <h2>Between rooms</h2>
            <p className="muted">
              Old notes from earlier this week get dropped. The next mission follows what you did, not what you hoped.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={dream.status === "running"}
            onClick={() => dispatch({ type: "dreamStart" })}
          >
            {dream.status === "running" ? "Working…" : dream.status === "done" ? "Run again" : "Run dream cycle"}
          </button>
        </div>
        <div className="stage-row">
          {STAGES.map((name, index) => {
            const done = dream.status === "done" || dream.stageIndex > index;
            const running = dream.status === "running" && dream.stageIndex === index;
            return (
              <span key={name} className={`stage${done ? " is-done" : ""}${running ? " is-run" : ""}`}>
                {index + 1}. {name}
              </span>
            );
          })}
        </div>
      </section>
      <div className="grid-2 align-start">
        <section className="card stack">
          <h2>Notes from this week</h2>
          {(learner?.seeded_noisy_logs ?? []).map((log) => (
            <p key={log.log_id} className="trace-item">
              <span className={dream.status === "done" && log.is_stale ? "is-stale" : undefined}>{log.text}</span>
              {dream.status === "done" && log.is_stale && log.reason_stale ? (
                <span className="muted"> Dropped: {log.reason_stale}</span>
              ) : null}
            </p>
          ))}
          {state.auditLog.slice(0, 4).map((entry) => (
            <p key={entry.id} className="trace-item">
              {entry.text}
            </p>
          ))}
        </section>
        <section className="card stack">
          <h2>What stays</h2>
          {dream.status === "idle" ? (
            <p className="muted">Run the cycle after you answer Alex. Early runs will not open a room.</p>
          ) : null}
          {dream.status === "running" ? <p>Reading the night so far…</p> : null}
          {dream.status === "done" ? (
            <div className="blueprint stack">
              <p>{dream.summary}</p>
              {unlocked ? (
                <Link className="btn btn-primary" href={`/desk/${unlocked.slug}`}>
                  Enter {unlocked.room_name}
                </Link>
              ) : (
                <Link className="btn btn-ghost" href="/missions">
                  Back to the map
                </Link>
              )}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
