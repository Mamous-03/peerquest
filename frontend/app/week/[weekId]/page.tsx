"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { regenerateWeek } from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";

export default function WeekMissionsPage() {
  const params = useParams<{ weekId: string }>();
  const weekId = typeof params.weekId === "string" ? params.weekId : "week_6";
  const { learnerId, weeksData, loading, refreshAll } = usePeerQuest();
  const [regenBusy, setRegenBusy] = useState(false);

  const week = weeksData?.weeks.find((w) => w.week_id === weekId) ?? null;

  async function handleRegenerateHere() {
    if (!week) return;
    setRegenBusy(true);
    try {
      await regenerateWeek(week.week_id, { learner_id: learnerId });
      await refreshAll();
    } finally {
      setRegenBusy(false);
    }
  }

  if (loading && !week) {
    return (
      <div className="card">
        <p className="muted">Loading week missions...</p>
      </div>
    );
  }

  if (!week) {
    return (
      <div className="card stack">
        <h2>Week not found</h2>
        <Link href="/" className="btn btn-navy" style={{ alignSelf: "flex-start" }}>
          Back to All Weeks
        </Link>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <header className="page-head">
        <div>
          <Link href="/" className="muted" style={{ fontWeight: 700, fontSize: "0.9rem" }}>
            &larr; All Weeks
          </Link>
          <h1 style={{ marginTop: 6 }}>{week.title}</h1>
          <p className="page-sub">{week.summary}</p>
        </div>
        <span className="badge badge-green">
          {week.completed_count} / {week.total_missions} completed
        </span>
      </header>

      {week.weakness_focus_note || (week.week_weaknesses?.length ?? 0) > 0 ? (
        <section className="card-soft" aria-label="Dreamer weakness log summary">
          <div className="spread">
            <strong>
              {week.adaptation_mode === "regenerate_week"
                ? "Dreamer Regenerated Week (Weakness Focus)"
                : week.adaptation_mode === "add_alex_drill"
                  ? "Dreamer Added Mission 4 Weakness Drill"
                  : "Dreamer Logged Weaknesses"}
            </strong>
            {week.adaptation_mode === "regenerate_week" ? (
              <span className="badge badge-danger">
                Round {(week.regeneration_count ?? 0) + 1}
              </span>
            ) : week.adaptation_mode === "add_alex_drill" ? (
              <span className="badge badge-warn">+1 Alex Drill</span>
            ) : null}
          </div>
          {week.weakness_focus_note ? (
            <p className="muted" style={{ fontSize: "0.9rem" }}>
              {week.weakness_focus_note}
            </p>
          ) : null}
          {(week.week_weaknesses?.length ?? 0) > 0 ? (
            <div className="row" style={{ gap: 8 }}>
              {week.week_weaknesses?.map((entry) => (
                <span
                  key={`${entry.mission_key}-${entry.weakness_code}`}
                  className={`badge ${entry.passed_mission ? "badge-warn" : "badge-danger"}`}
                  title={entry.last_detail}
                >
                  {entry.label}: {entry.count}x ({entry.passed_mission ? "passed" : "needs fix"})
                </span>
              ))}
            </div>
          ) : null}
          {week.pending_regeneration ? (
            <div>
              <button
                type="button"
                className="btn btn-green"
                disabled={regenBusy}
                onClick={() => void handleRegenerateHere()}
              >
                {regenBusy ? "Regenerating Week..." : "Regenerate Week Missions"}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="missions-grid" aria-label="Week missions">
        {week.missions.map((mission) => (
          <article key={mission.mission_key} className="card card-fill">
            <div className="spread">
              <span className="badge">{mission.tool_label}</span>
              <span className={`badge ${mission.completed ? "badge-pass" : ""}`}>
                {mission.completed ? "Done" : "Open"}
              </span>
            </div>

            <div>
              <h2>{mission.title}</h2>
              <p className="muted" style={{ marginTop: 6 }}>
                {mission.summary}
              </p>
            </div>

            <div className="card-footer-action">
              <Link
                href={`/week/${week.week_id}/mission/${mission.mission_number}`}
                className={`btn btn-block ${mission.completed ? "btn-outline" : "btn-green"}`}
              >
                {mission.completed
                  ? `Replay Mission ${mission.mission_number}`
                  : `Start Mission ${mission.mission_number}`}
              </Link>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
