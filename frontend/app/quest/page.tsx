"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { RoadmapMission } from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";

function DoorArt({ type, active }: { type: RoadmapMission["mission_type"]; active: boolean }) {
  const accent =
    type === "trace"
      ? "#38bdf8"
      : type === "patch"
        ? "#c084fc"
        : type === "teach_alex"
          ? "#34d399"
          : "#f43f5e";

  return (
    <div className="door-art">
      <svg viewBox="0 0 360 150" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={`bg-${type}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#160f36" />
            <stop offset="100%" stopColor={active ? "#2d195e" : "#120d26"} />
          </linearGradient>
        </defs>
        <rect width="360" height="150" fill={`url(#bg-${type})`} />
        <path d="M0 124 L70 92 L130 112 L195 72 L265 104 L360 66 L360 150 L0 150 Z" fill="#0b081b" opacity="0.7" />
        <circle cx="180" cy="72" r={active ? 34 : 26} fill="none" stroke={accent} strokeWidth="2.5" opacity="0.85" />
        <circle cx="180" cy="72" r={active ? 18 : 14} fill={accent} opacity="0.24" />
        <path d="M168 72 h24 M180 60 v24" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function missionDestination(weekNumber: number, mission: RoadmapMission): string {
  if (mission.mission_type === "dreamer_boss") {
    return `/desk/${mission.chapter_id}`;
  }
  return `/play?week=${weekNumber}&mission=${mission.mission_id}&chapter=${mission.chapter_id}`;
}

function QuestCarouselInner() {
  const searchParams = useSearchParams();
  const requestedWeek = Number(searchParams.get("week") || "1");
  const { roadmap, loading } = usePeerQuest();

  const playableWeeks = (roadmap?.weeks ?? []).filter((w) => !w.locked && w.missions.length > 0);
  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(requestedWeek || 1);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  useEffect(() => {
    if (requestedWeek && playableWeeks.some((w) => w.week_number === requestedWeek)) {
      setSelectedWeekNum(requestedWeek);
    }
  }, [requestedWeek, playableWeeks.length]);

  const activeWeek =
    playableWeeks.find((w) => w.week_number === selectedWeekNum) ?? playableWeeks[0] ?? null;
  const missions = activeWeek?.missions ?? [];

  useEffect(() => {
    if (!missions.length) return;
    const firstUnlockedIdx = missions.findIndex((m) => m.status === "unlocked");
    setActiveIndex(firstUnlockedIdx >= 0 ? firstUnlockedIdx : 0);
  }, [activeWeek?.week_number, missions.length]);

  if (loading && !roadmap) {
    return (
      <div className="panel">
        <p className="muted">Loading 4-door Glitch Vault carousel...</p>
      </div>
    );
  }

  if (!activeWeek || missions.length === 0) {
    return (
      <div className="panel stack-gap">
        <h2>No Unlocked Missions Found</h2>
        <Link className="primary" href="/">
          Return to My Quest -&gt;
        </Link>
      </div>
    );
  }

  const safeIdx = Math.min(activeIndex, missions.length - 1);
  const centerMission = missions[safeIdx];
  const prevIdx = (safeIdx - 1 + missions.length) % missions.length;
  const nextIdx = (safeIdx + 1) % missions.length;
  const slots = [
    { mission: missions[prevIdx], idx: prevIdx, pos: "is-side" },
    { mission: centerMission, idx: safeIdx, pos: "is-active" },
    { mission: missions[nextIdx], idx: nextIdx, pos: "is-side" },
  ];

  const completedInWeek = missions.filter((m) => m.status === "completed").length;
  const weekPct = Math.round((completedInWeek / missions.length) * 100);

  return (
    <div className="missions-hud">
      <header className="missions-topbar">
        <div>
          <p className="quest-kicker" style={{ marginTop: 0 }}>
            {roadmap?.storyline_title ?? "Escape the Glitch Vault"}
          </p>
          <h1 className="journey-title">MISSIONS · {activeWeek.title}</h1>
        </div>
        <div className="week-tabs">
          {playableWeeks.map((wk) => (
            <button
              key={wk.week_number}
              type="button"
              className={wk.week_number === activeWeek.week_number ? "week-tab is-active" : "week-tab"}
              onClick={() => setSelectedWeekNum(wk.week_number)}
            >
              Week {wk.week_number} ({wk.missions.length} Doors)
            </button>
          ))}
        </div>
      </header>

      <section className="carousel-stage" aria-label="4-Door Mission Selector">
        <button
          type="button"
          className="carousel-arrow"
          aria-label="Previous door"
          onClick={() => setActiveIndex(prevIdx)}
        >
          &lt;
        </button>

        <div className="carousel-cards">
          {slots.map(({ mission, idx, pos }) => {
            const isActive = pos === "is-active";
            const badgeText =
              mission.status === "completed"
                ? "CLEARED"
                : mission.locked
                  ? "LOCKED"
                  : "START";
            const crestClass =
              mission.status === "completed"
                ? "start-crest is-completed"
                : mission.locked
                  ? "start-crest is-locked"
                  : "start-crest";

            return (
              <article
                key={`${mission.mission_id}-${pos}`}
                className={`door-card ${pos}${mission.locked ? " is-locked" : ""}`}
                onClick={!isActive ? () => setActiveIndex(idx) : undefined}
              >
                {isActive ? <span className={crestClass}>{badgeText}</span> : null}

                <div className="spread">
                  <span className="eyebrow">0{mission.mission_number} · {mission.difficulty}</span>
                  <span
                    className={`status ${
                      mission.status === "completed"
                        ? "completed"
                        : mission.locked
                          ? "locked"
                          : "progress"
                    }`}
                  >
                    {mission.status === "completed" ? "Cleared" : mission.locked ? "Locked" : "Open"}
                  </span>
                </div>

                <h2 style={{ margin: 0, fontSize: isActive ? "1.22rem" : "1rem" }}>{mission.title}</h2>
                <DoorArt type={mission.mission_type} active={isActive} />

                <div className="door-meta-box">
                  <span>{mission.room_name}</span>
                  <strong>{mission.mission_type.replace("_", " ").toUpperCase()}</strong>
                </div>

                {isActive ? (
                  mission.locked ? (
                    <p className="muted" style={{ fontSize: "0.85rem" }}>
                      Unlock requirement: <strong>{mission.unlock_condition}</strong>
                    </p>
                  ) : (
                    <Link
                      className="primary wide"
                      href={missionDestination(activeWeek.week_number, mission)}
                    >
                      {mission.status === "completed"
                        ? `Replay Door ${mission.mission_number} ->`
                        : `Enter Door ${mission.mission_number} ->`}
                    </Link>
                  )
                ) : null}
              </article>
            );
          })}
        </div>

        <button
          type="button"
          className="carousel-arrow"
          aria-label="Next door"
          onClick={() => setActiveIndex(nextIdx)}
        >
          &gt;
        </button>
      </section>

      <div className="door-dots">
        {missions.map((m, idx) => (
          <button
            key={m.mission_id}
            type="button"
            className={idx === safeIdx ? "door-dot is-active" : "door-dot"}
            onClick={() => setActiveIndex(idx)}
          >
            0{m.mission_number} {m.room_name}
          </button>
        ))}
      </div>

      <footer className="hud-footer">
        <div>
          <p className="eyebrow">Mission Story Beat &amp; Flaw Focus</p>
          <strong style={{ display: "block", marginTop: 4 }}>{centerMission.story_beat}</strong>
          <p className="muted" style={{ marginTop: 6 }}>
            Focus: {centerMission.flaw_focus}
          </p>
        </div>
        <div className="stack-gap" style={{ gap: 8 }}>
          <div className="spread">
            <span>Door Completion ({completedInWeek}/{missions.length})</span>
            <strong>{weekPct}%</strong>
          </div>
          <div className="chase-track">
            <div className="chase-fill" style={{ width: `${roadmap?.monster_distance ?? 65}%` }} />
          </div>
          <small className="muted">
            {roadmap?.escaped_vault
              ? "Vault Escaped! Monster Distance: 100m"
              : `Glitch Hound Distance: ${roadmap?.monster_distance ?? 65}m / 100m`}
          </small>
        </div>
      </footer>
    </div>
  );
}

export default function QuestPage() {
  return (
    <Suspense fallback={<div className="panel">Loading missions...</div>}>
      <QuestCarouselInner />
    </Suspense>
  );
}
