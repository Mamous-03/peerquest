"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { BugHuntMission } from "@/components/BugHuntMission";
import { DreamerMission } from "@/components/DreamerMission";
import { WarmupMission } from "@/components/WarmupMission";
import { usePeerQuest } from "@/lib/peerquest";

export default function MissionPage() {
  const params = useParams<{ weekId: string; missionNum: string }>();
  const weekId = typeof params.weekId === "string" ? params.weekId : "week_6";
  const missionNum = Number(params.missionNum || "1");
  const { weeksData, loading } = usePeerQuest();

  const week = weeksData?.weeks.find((w) => w.week_id === weekId) ?? null;

  if (loading && !week) {
    return (
      <div className="card">
        <p className="muted">Loading mission...</p>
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

  const safeNum =
    missionNum === 4 && week.missions.length >= 4
      ? 4
      : missionNum === 2 || missionNum === 3
        ? missionNum
        : 1;

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="spread">
        <div>
          <Link
            href={`/week/${week.week_id}`}
            className="muted"
            style={{ fontWeight: 700, fontSize: "0.9rem" }}
          >
            &larr; {week.title}
          </Link>
          <h1 style={{ marginTop: 4 }}>
            {week.missions[safeNum - 1]?.title ?? `Mission ${safeNum}`}
          </h1>
        </div>

        <nav className="mission-tabs" aria-label="Week missions">
          {week.missions.map((m) => (
            <Link
              key={m.mission_key}
              href={`/week/${week.week_id}/mission/${m.mission_number}`}
              className={`mission-tab ${m.mission_number === safeNum ? "is-active" : ""}`}
            >
              {m.mission_number}.{" "}
              {m.mission_number === 1
                ? "Warmup"
                : m.mission_number === 2
                  ? "Catch Bug"
                  : m.mission_number === 3
                    ? "Teach & Plan"
                    : "Weakness Drill"}
              {m.completed ? " ✓" : ""}
            </Link>
          ))}
        </nav>
      </div>

      {safeNum === 1 ? <WarmupMission week={week} /> : null}
      {safeNum === 2 ? <BugHuntMission week={week} /> : null}
      {safeNum === 3 ? <DreamerMission week={week} /> : null}
      {safeNum === 4 && week.missions[3] ? (
        <BugHuntMission week={week} missionOverride={week.missions[3]} />
      ) : null}
    </div>
  );
}
