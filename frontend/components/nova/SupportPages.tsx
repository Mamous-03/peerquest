"use client";

import Link from "next/link";
import { usePeerQuest } from "@/lib/peerquest";
import { Icon } from "./Icons";

export function ProgressView() {
  const { learnerId, loading, progress, roadmap } = usePeerQuest();
  const currentRoadmap = roadmap?.learner.learner_id === learnerId ? roadmap : null;
  const currentProgress = progress?.learner.learner_id === learnerId ? progress : null;
  const quests = currentRoadmap?.weeks.filter((week) => week.missions.length > 0) ?? [];
  const clearedTypes = new Set(
    quests.flatMap((week) => week.missions)
      .filter((mission) => mission.status === "completed")
      .map((mission) => mission.mission_type),
  );

  const badges = [
    { title: "Signal Finder", task: "Get through the search puzzle.", earned: clearedTypes.has("trace") },
    { title: "Bridge Builder", task: "Get through the code repair puzzle.", earned: clearedTypes.has("patch") },
    { title: "Alex’s Mentor", task: "Work through a rule with Alex.", earned: clearedTypes.has("teach_alex") },
    { title: "Vault Escapee", task: "Beat a quest’s final challenge.", earned: clearedTypes.has("dreamer_boss") },
    { title: "Proof Defender", task: "Stand by your test result when Alex challenges it.", earned: (currentProgress?.pushback_outcomes.hold_firm ?? 0) > 0 },
    { title: "Quest Creator", task: "Turn lecture slides into a quest.", earned: Boolean(currentRoadmap?.generated_chapters.length) },
  ];
  const earnedCount = badges.filter((badge) => badge.earned).length;

  return (
    <div className="stack-gap">
      <h1 className="journey-title">Progress &amp; Achievements</h1>

      {!currentRoadmap ? (
        <p className="panel" role="status">
          {loading ? "Loading your progress…" : "Your progress is unavailable. Use Reconnect above to try again."}
        </p>
      ) : (
        <div className="learning-dashboard">
          <section className="panel stack-gap" aria-labelledby="quest-progress-title">
            <h2 id="quest-progress-title">Quest progress</h2>
            {quests.length > 0 ? (
              <ul className="dashboard-list">
                {quests.map((week) => {
                  const cleared = week.missions.filter((mission) => mission.status === "completed").length;
                  const title = week.title.replace(/^Week \d+:\s*/, "");
                  const complete = week.status === "completed";
                  return (
                    <li key={week.week_number} className="stack-gap dashboard-quest">
                      <div className="spread">
                        <h3>{title}</h3>
                        {week.locked ? <span className="status locked">Locked</span> : null}
                      </div>
                      <div className="quest-story-progress">
                        <span>{cleared} of {week.missions.length} doors cleared</span>
                        <progress aria-label={`${title} doors cleared`} value={cleared} max={week.missions.length} />
                      </div>
                      {week.locked ? (
                        <p className="muted">Clear the previous quest to open this one.</p>
                      ) : (
                        <div>
                          <Link className="chip-btn" href={`/quest?week=${week.week_number}`} aria-label={`${complete ? "Revisit" : "Open"} ${title}`}>
                            {complete ? "Revisit quest" : cleared > 0 ? "Continue quest" : "Start quest"} →
                          </Link>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted">Your quests will appear here when they’re ready.</p>
            )}
          </section>

          <section className="panel stack-gap" aria-labelledby="badges-title">
            <div className="spread">
              <h2 id="badges-title">Badges</h2>
              <span className="muted">{earnedCount} of {badges.length} earned</span>
            </div>
            <ul className="dashboard-list">
              {badges.map((badge) => (
                <li key={badge.title} className="dashboard-badge">
                  <span className={`dashboard-badge-icon${badge.earned ? " is-earned" : ""}`} aria-hidden="true">
                    <Icon name={badge.earned ? "trophy" : "lock"} />
                  </span>
                  <div>
                    <h3>{badge.title}</h3>
                    <p className="muted">{badge.task}</p>
                  </div>
                  <span className={`status ${badge.earned ? "completed" : "locked"}`}>{badge.earned ? "Earned" : "Locked"}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
