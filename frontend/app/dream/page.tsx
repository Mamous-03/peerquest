"use client";

import Link from "next/link";
import { usePeerQuest } from "@/lib/peerquest";

export default function DreamPage() {
  const { roadmap, progress } = usePeerQuest();
  const choice = roadmap?.dreamer_flaw_choice;

  return (
    <div className="stack-gap">
      <header className="journey-head">
        <div>
          <h1 className="journey-title">Dreamer Memory &amp; Boss Forge</h1>
          <p className="muted">
            Dreamer prunes stale logs behind the scenes, tracks mistakes across Missions 1 to 3, and assigns Alex&apos;s Mission 4 Boss flaw.
          </p>
        </div>
        {choice ? (
          <Link className="primary" href={`/desk/${choice.next_chapter_id}`}>
            Launch {choice.next_chapter_title} -&gt;
          </Link>
        ) : null}
      </header>

      {choice ? (
        <section className="panel stack-gap">
          <div className="spread">
            <h2>Current Boss Assignment</h2>
            <span className="tag-chip is-amber">{choice.source}</span>
          </div>
          <strong>{choice.next_chapter_title}</strong>
          <p className="muted">Focus: {choice.chosen_flaw_focus}</p>
          <p>{choice.reason}</p>
          <div className="tag-row">
            {choice.based_on_mistakes.map((m) => (
              <span key={m} className="tag-chip">
                {m}
              </span>
            ))}
          </div>
        </section>
      ) : null}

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
          <p className="muted">Finish a Boss Door session in Challenges to trigger Dreamer Nova Pro consolidation.</p>
        )}
      </section>
    </div>
  );
}
