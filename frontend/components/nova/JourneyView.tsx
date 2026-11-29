"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import type { GeneratedChapterRecord } from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";
import { questOpening } from "@/lib/quest-story";
import { Icon } from "./Icons";

const lectureWeeks = Array.from({ length: 16 }, (_, index) => `Week ${index + 1}`);

type WeekFilter = "all" | "unlocked" | "completed" | "locked";

type Spire = { x: number; w: number; h: number; tip?: boolean };

const farSpires: Spire[] = [
  { x: 18, w: 34, h: 36 },
  { x: 64, w: 16, h: 52, tip: true },
  { x: 92, w: 42, h: 32 },
  { x: 148, w: 14, h: 48, tip: true },
  { x: 174, w: 46, h: 44 },
  { x: 236, w: 16, h: 66, tip: true },
  { x: 264, w: 40, h: 40 },
  { x: 320, w: 14, h: 58, tip: true },
  { x: 348, w: 46, h: 36 },
  { x: 408, w: 16, h: 52, tip: true },
  { x: 436, w: 44, h: 34 },
];

const nearSpires: Spire[] = [
  { x: 6, w: 20, h: 58, tip: true },
  { x: 34, w: 38, h: 84 },
  { x: 82, w: 12, h: 112, tip: true },
  { x: 104, w: 44, h: 68 },
  { x: 162, w: 14, h: 102, tip: true },
  { x: 186, w: 50, h: 78 },
  { x: 250, w: 12, h: 96, tip: true },
  { x: 274, w: 36, h: 62 },
  { x: 326, w: 14, h: 108, tip: true },
  { x: 350, w: 42, h: 72 },
  { x: 408, w: 12, h: 88, tip: true },
  { x: 430, w: 40, h: 54 },
];

function skylinePath(towers: Spire[], width = 480, ground = 168) {
  let d = `M0 ${ground}`;
  for (const tower of towers) {
    const top = ground - tower.h;
    if (tower.tip) {
      const mid = tower.x + tower.w / 2;
      d += ` L${tower.x} ${ground} L${tower.x} ${top + 18} L${mid} ${top} L${tower.x + tower.w} ${top + 18} L${tower.x + tower.w} ${ground}`;
    } else {
      d += ` L${tower.x} ${ground} L${tower.x} ${top} L${tower.x + tower.w} ${top} L${tower.x + tower.w} ${ground}`;
    }
  }
  return `${d} L${width} ${ground} L${width} ${ground + 6} L0 ${ground + 6} Z`;
}

function ChapterSkyline({ id }: { id: string }) {
  const sky = `chapter-sky-${id}`;
  const glow = `chapter-glow-${id}`;
  const moon = `chapter-moon-${id}`;
  const fade = `chapter-fade-${id}`;
  return (
    <svg className="chapter-sky" viewBox="0 0 480 168" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#120a34" />
          <stop offset="34%" stopColor="#3c2280" />
          <stop offset="62%" stopColor="#8a4eb4" />
          <stop offset="84%" stopColor="#e7a6e4" />
          <stop offset="100%" stopColor="#f3c4ee" />
        </linearGradient>
        <radialGradient id={glow} cx="0.74" cy="0.22" r="0.48">
          <stop offset="0%" stopColor="#fff7ff" stopOpacity="0.55" />
          <stop offset="28%" stopColor="#d8b4fe" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#d8b4fe" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={moon} cx="38%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="62%" stopColor="#efe7ff" />
          <stop offset="100%" stopColor="#c4b5fd" />
        </radialGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="70%" stopColor="#110f1c" stopOpacity="0" />
          <stop offset="100%" stopColor="#110f1c" />
        </linearGradient>
      </defs>
      <rect width="480" height="168" fill={`url(#${sky})`} />
      <rect width="480" height="168" fill={`url(#${glow})`} />
      <circle cx="228" cy="36" r="22" fill={`url(#${moon})`} />
      <path fill="#6d4ca6" opacity="0.55" d={skylinePath(farSpires)} />
      <path fill="#160d30" d={skylinePath(nearSpires)} />
      <rect width="480" height="168" fill={`url(#${fade})`} />
    </svg>
  );
}

function CompanionBotSvg() {
  return (
    <div className="bot-orb" aria-hidden="true">
      <svg width="52" height="52" viewBox="0 0 64 64" fill="none">
        <line x1="32" y1="6" x2="32" y2="14" stroke="#e9d5ff" strokeWidth="3" strokeLinecap="round" />
        <circle cx="32" cy="6" r="3" fill="#3ee0c5" />
        <rect x="14" y="16" width="36" height="28" rx="12" fill="#f5f3ff" stroke="#c084fc" strokeWidth="2.5" />
        <rect x="20" y="23" width="24" height="14" rx="7" fill="#171132" />
        <path d="M25 30 Q27 27 29 30" stroke="#7ef6e4" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M35 30 Q37 27 39 30" stroke="#7ef6e4" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="24" y="47" width="16" height="10" rx="5" fill="#d8b4fe" />
      </svg>
    </div>
  );
}

export function JourneyView() {
  const { learnerId, roadmap, loading, backendOnline, uploadLectureFiles } = usePeerQuest();
  const [filter, setFilter] = useState<WeekFilter>("all");

  const [slidesFile, setSlidesFile] = useState<File | null>(null);
  const [exerciseFile, setExerciseFile] = useState<File | null>(null);
  const [lectureWeek, setLectureWeek] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastGenerated, setLastGenerated] = useState<GeneratedChapterRecord | null>(null);

  const weeks = useMemo(() => roadmap?.weeks ?? [], [roadmap]);
  const visibleWeeks = useMemo(
    () => weeks.filter((wk) => (filter === "all" ? true : wk.status === filter)),
    [weeks, filter],
  );

  const completedMissions = roadmap?.completed_count ?? 0;
  const totalMissions = roadmap?.total_missions ?? 4;

  const activeWeek = weeks.find((week) => !week.locked && week.missions.some((mission) => mission.status === "unlocked"))
    ?? weeks.find((week) => !week.locked && week.missions.length > 0);
  const activeQuestHref = activeWeek ? `/quest?week=${activeWeek.week_number}` : "/quest";
  const storyStarted = activeWeek?.missions.some((mission) => mission.status === "completed");
  const generatedWeek = lastGenerated
    ? weeks.find((week) => week.missions.some((mission) => mission.chapter_id === lastGenerated.chapter_id))
    : undefined;

  async function handleGenerateSubmit(event: FormEvent) {
    event.preventDefault();
    if (!slidesFile) {
      setUploadError("Select a .pdf, .txt, or .md lecture slide file first.");
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append("slides_file", slidesFile);
      if (exerciseFile) {
        formData.append("exercise_file", exerciseFile);
      }
      formData.append("learner_id", learnerId);
      formData.append("week_label", lectureWeek);
      formData.append("demo_mode", "false");

      const created = await uploadLectureFiles(formData);
      setLastGenerated(created);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="quest-page">
      <header className="quest-head">
        <div className="quest-copy">
          <h1 className="journey-title">
            Your Learning <em>Journey</em>
          </h1>
          <p className="quest-course">
            {roadmap?.course.replace(/^TUM CIT\s*·\s*/, "") ?? "Grundlagen: Algorithmen und Datenstrukturen (IN0007)"}
          </p>
          <p className="quest-kicker">Quest. Reflect. Conquer.</p>
        </div>
        <dl className="quest-readout" aria-label="Quest status">
          <div>
            <dt>Story</dt>
            <dd>{roadmap?.storyline_title ?? "Escape the Glitch Vault"}</dd>
          </div>
          <div>
            <dt>Doors cleared</dt>
            <dd>{completedMissions} of {totalMissions}</dd>
          </div>
        </dl>
      </header>

      <details className="panel upload-box">
        <summary className="upload-toggle">
          <span className="upload-toggle-copy">
            <span className="upload-title">Journey begins Here</span>
            <span className="muted">Upload lecture slides</span>
          </span>
          <span className="upload-toggle-action" aria-hidden="true">
            <span className="upload-expand">+ Expand</span>
            <span className="upload-minimize">− Minimize</span>
          </span>
        </summary>
        <div className="upload-content stack-gap">
          <div className="spread">
            <div>
              <p className="muted">
                Parses your slides here DE/EN (<code>.pdf</code>, <code>.txt</code>, <code>.md</code>)
              </p>
            </div>
            <span className="tag-chip is-green">Up to 120 pages</span>
          </div>

          <form className="stack-gap" onSubmit={handleGenerateSubmit}>
            <div className="grid-2">
              <div className="upload-field">
                <label htmlFor="slides-file">1. Lecture Slides</label>
                <input
                  id="slides-file"
                  type="file"
                  accept=".pdf,.txt,.md"
                  className="upload-input"
                  onChange={(e) => setSlidesFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <div className="upload-field">
                <label htmlFor="exercise-file">2. Exercise Sheet (optional)</label>
                <input
                  id="exercise-file"
                  type="file"
                  accept=".pdf,.txt,.md"
                  className="upload-input"
                  onChange={(e) => setExerciseFile(e.target.files?.[0] ?? null)}
                />
              </div>
            </div>

            <div className="upload-field upload-week">
              <label htmlFor="lecture-week">Which lecture week are these slides for?</label>
              <select
                id="lecture-week"
                className="upload-input"
                value={lectureWeek}
                onChange={(event) => setLectureWeek(event.target.value)}
                disabled={uploading}
                required
              >
                <option value="" disabled>Select a week</option>
                {lectureWeeks.map((week) => <option key={week}>{week}</option>)}
              </select>
            </div>

            {uploadError ? <p className="tag-chip is-red">{uploadError}</p> : null}

            <div className="row">
              <button type="submit" className="primary" disabled={uploading || loading || !backendOnline}>
                {uploading ? "Parsing PDF & Generating Storyline..." : "Start the Quest!"}
              </button>
              <span className="muted">Demo: Lecture 6 Suchstrukturen + Aufgabenblatt 7</span>
            </div>
          </form>

          {lastGenerated ? (
            <div className="panel" style={{ background: "#121024" }}>
              <div className="spread">
                <strong>
                  Created for {lastGenerated.week_label} · {lastGenerated.storyline.chapter_title} ({lastGenerated.parsed_summary.slide_count} pages)
                </strong>
                <span className="tag-chip is-green">
                  {lastGenerated.ai_source} · {lastGenerated.parsed_summary.matched_algorithm}
                </span>
              </div>
              <p className="muted" style={{ marginTop: 6 }}>
                {lastGenerated.storyline.storyline_hook}
              </p>
              <div className="tag-row" style={{ marginTop: 10 }}>
                {lastGenerated.parsed_summary.extracted_topics.map((topic) => (
                  <span key={topic} className="tag-chip">
                    {topic}
                  </span>
                ))}
                {lastGenerated.s3_key ? (
                  <span className="tag-chip is-amber">Stored: {lastGenerated.storage_backend.toUpperCase()}</span>
                ) : null}
              </div>
              <div className="row" style={{ marginTop: 12 }}>
                {generatedWeek && !generatedWeek.locked ? (
                  <Link className="primary" href={`/quest?week=${generatedWeek.week_number}`}>Open generated quest →</Link>
                ) : (
                  <p className="muted">Your quest is saved. Clear the previous quest’s final door to open it.</p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </details>

      <div className="journey-layout">
        <div className="stack-gap">
          <section className="quest-summary spread">
            {activeWeek ? <p className="muted">{questOpening(activeWeek)}</p> : null}
            <Link className="primary" href={activeQuestHref}>
              {activeWeek?.status === "completed" ? "Revisit the story" : storyStarted ? "Continue the story" : "Begin the story"} →
            </Link>
          </section>

          <div className="filter-bar" role="tablist" aria-label="Filter course weeks">
            {(
              [
                { id: "all", label: `All Weeks (${weeks.length})` },
                { id: "unlocked", label: `In Progress (${weeks.filter((w) => w.status === "unlocked").length})` },
                { id: "completed", label: `Completed (${weeks.filter((w) => w.status === "completed").length})` },
                { id: "locked", label: `Locked (${weeks.filter((w) => w.status === "locked").length})` },
              ] as { id: WeekFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                className={filter === tab.id ? "filter is-active" : "filter"}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading && !roadmap ? (
            <section className="panel">
              <p className="muted">Syncing roadmap from AWS DynamoDB and FastAPI...</p>
            </section>
          ) : (
            <div className="chapter-grid">
              {visibleWeeks.map((week) => {
                const sourceWeek = roadmap?.generated_chapters.find((chapter) =>
                  chapter.chapter_id === week.missions[0]?.chapter_id,
                )?.week_label;
                const weekDone = week.missions.filter((m) => m.status === "completed").length;
                const weekTotal = Math.max(1, week.missions.length);
                const weekPct = week.missions.length ? Math.round((weekDone / weekTotal) * 100) : 0;
                const statusClass =
                  week.status === "completed" ? "completed" : week.locked ? "locked" : "progress";

                return (
                  <article key={week.week_number} className={`chapter-card is-${statusClass}`}>
                    <div className="chapter-banner">
                      <ChapterSkyline id={`week-${week.week_number}`} />
                    </div>
                    <div className="chapter-body">
                      <div className="chapter-top">
                        <div className="chapter-id">
                          <span className="chapter-icon">
                            <Icon name={week.week_number === 1 ? "search" : week.locked ? "lock" : "nodes"} />
                          </span>
                          <div className="chapter-copy">
                            <p className="eyebrow">{sourceWeek ? `Lecture ${sourceWeek}` : `Week ${week.week_number}`}</p>
                            <h3>{week.title}</h3>
                          </div>
                        </div>
                        <span className={`status ${statusClass}`}>
                          {week.status === "completed" ? "Completed" : week.locked ? "Locked" : "Unlocked"}
                        </span>
                      </div>
                      <p className="muted">{questOpening(week)}</p>
                      <div className="meter-row">
                        <div className="bar">
                          <span style={{ width: `${weekPct}%` }} />
                        </div>
                        <span className="percent">
                          {week.missions.length ? `${weekDone}/${weekTotal} doors` : "Coming soon"}
                        </span>
                      </div>
                      {!week.locked ? (
                        <div className="row">
                          <Link className="primary wide" href={`/quest?week=${week.week_number}`}>
                            {week.status === "completed" ? "Revisit quest" : "Open quest"} →
                          </Link>
                        </div>
                      ) : (
                        <p className="muted">{week.missions.length
                          ? "Clear the previous quest’s final door to open this quest."
                          : "Upload lecture slides above to add a custom quest."}</p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <aside className="stack-gap">
          <section className="panel meet companion-bot">
            <CompanionBotSvg />
            <h2>
              Meet <em>Alex</em>
            </h2>
            <p className="muted">
              Your AI classmate in TUM IN0007. Teach Alex the real invariant in Door 3, then break Alex&apos;s buggy code in Door 4!
            </p>
            <Link className="primary wide" href={activeQuestHref}>
              Open the story →
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
