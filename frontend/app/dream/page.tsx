"use client";

import { usePeerQuest } from "@/lib/peerquest";

export default function DreamPage() {
  const { progress } = usePeerQuest();

  return (
    <div className="stack-gap">
      <header className="journey-head">
        <div>
          <h1 className="journey-title">Dreamer History</h1>
          <p className="muted">Review what you learned in completed Boss sessions.</p>
        </div>
      </header>

      <section className="panel stack-gap">
        <h2>Consolidated Dream Blueprints ({progress?.recent_dreams.length ?? 0})</h2>
        {progress?.recent_dreams.length ? (
          progress.recent_dreams.map((dream) => (
            <div key={dream.dream_id} className="panel" style={{ background: "#110f1f" }}>
              <div className="spread">
                <strong>{dream.blueprint.next_chapter_title}</strong>
                <span className="tag-chip is-green">
                  {dream.blueprint.outcome_branch} · {dream.ai_source}
                </span>
              </div>
              <p className="muted" style={{ marginTop: 6 }}>
                {dream.blueprint.rationale}
              </p>
            </div>
          ))
        ) : (
          <p className="muted">Finish the final door in Missions to review what you learned.</p>
        )}
      </section>
    </div>
  );
}
