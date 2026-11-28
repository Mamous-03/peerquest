"use client";

import { useSession } from "@/lib/session";

export function MasteryBoard() {
  const { state } = useSession();
  const entries = Object.entries(state.mastery);
  return (
    <div className="stack">
      <div className="grid-2 align-start">
        <section className="card stack">
          <h2>Learning parameters</h2>
          <p className="muted">These start at different levels for Maya and Jonas. Only a real attempt moves them.</p>
          {entries.map(([name, value]) => (
            <div key={name}>
              <div className="spread">
                <span>{name}</span>
                <strong>{value}</strong>
              </div>
              <div className="bar" aria-hidden="true">
                <div className="bar-fill" style={{ width: `${value}%` }} />
              </div>
            </div>
          ))}
        </section>
        <section className="card stack">
          <h2>Blind spots and strengths</h2>
          {state.blindSpots.length === 0 ? (
            <p className="muted">Nothing logged yet. A wrong pin, a fold, or a defended reason will show up here.</p>
          ) : (
            state.blindSpots.map((spot) => (
              <article key={spot.code} className="trace-item">
                <div className="spread">
                  <strong>{spot.label}</strong>
                  <span className={`pill ${spot.severity === "high" ? "pill-danger" : spot.severity === "medium" ? "pill-warn" : "pill-success"}`}>
                    {spot.severity}
                  </span>
                </div>
                <p className="muted">{spot.evidence}</p>
              </article>
            ))
          )}
        </section>
      </div>
      <section className="card stack">
        <h2>What happened</h2>
        {state.auditLog.length === 0 ? (
          <p className="muted">The night has not started inside a room yet.</p>
        ) : (
          state.auditLog.map((entry) => (
            <p key={entry.id} className="trace-item">
              {entry.text}
            </p>
          ))
        )}
      </section>
    </div>
  );
}
