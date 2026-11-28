"use client";

import Link from "next/link";
import { useState } from "react";
import { UploadSlidesModal } from "@/components/UploadSlidesModal";
import { usePeerQuest } from "@/lib/peerquest";

export default function HomePage() {
  const { weeksData, loading } = usePeerQuest();
  const [uploadOpen, setUploadOpen] = useState(false);

  const weeks = weeksData?.weeks ?? [];
  const recommendedId = weeksData?.recommended_week_id ?? "week_6";

  return (
    <div className="stack" style={{ gap: 20 }}>
      <header className="page-head">
        <div>
          <h1>Study Weeks</h1>
          <p className="page-sub">
            Pick a week to practice 3 short missions: test a rule, catch Alex&apos;s bug, and review your plan.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-green"
          onClick={() => setUploadOpen(true)}
        >
          + Add Week from Slides
        </button>
      </header>

      {loading && weeks.length === 0 ? (
        <div className="card">
          <p className="muted">Loading study weeks...</p>
        </div>
      ) : (
        <section className="weeks-grid" aria-label="All study weeks">
          {weeks.map((week) => {
            const pct = Math.round((week.completed_count / week.total_missions) * 100);
            const isRecommended = week.week_id === recommendedId;
            const isDone = week.completed_count === week.total_missions;
            const loggedMistakes = (week.week_weaknesses ?? []).reduce(
              (sum, entry) => sum + entry.count,
              0,
            );

            return (
              <article key={week.week_id} className="card card-fill">
                <div className="spread">
                  <span className="badge">Week {week.week_number}</span>
                  <div className="row" style={{ gap: 6 }}>
                    {week.adaptation_mode === "add_alex_drill" ? (
                      <span className="badge badge-warn">+1 Weakness Drill</span>
                    ) : week.adaptation_mode === "regenerate_week" ? (
                      <span className="badge badge-danger">
                        Weakness Focus · Round {(week.regeneration_count ?? 0) + 1}
                      </span>
                    ) : null}
                    {isDone ? (
                      <span className="badge badge-pass">Completed</span>
                    ) : isRecommended ? (
                      <span className="badge badge-green">Recommended</span>
                    ) : week.is_custom ? (
                      <span className="badge">Uploaded</span>
                    ) : (
                      <span className="badge">Ready</span>
                    )}
                  </div>
                </div>

                <div>
                  <h2>{week.title}</h2>
                  <p className="muted" style={{ marginTop: 6 }}>
                    {week.summary}
                  </p>
                </div>

                {loggedMistakes > 0 ? (
                  <div className="row" style={{ gap: 6 }}>
                    <span className="badge badge-warn">
                      {loggedMistakes} logged mistake{loggedMistakes === 1 ? "" : "s"}
                    </span>
                  </div>
                ) : null}

                <div className="stack" style={{ gap: 6 }}>
                  <div className="spread" style={{ fontSize: "0.86rem" }}>
                    <span className="muted">{week.topic}</span>
                    <strong>
                      {week.completed_count} / {week.total_missions} missions
                    </strong>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="card-footer-action">
                  <Link
                    href={`/week/${week.week_id}`}
                    className={`btn btn-block ${isRecommended ? "btn-green" : "btn-navy"}`}
                  >
                    {week.completed_count > 0
                      ? "Continue Week"
                      : `Open ${week.total_missions} Missions`}
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <UploadSlidesModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
    </div>
  );
}
