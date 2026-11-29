"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { GeneratedChapterRecord, RoadmapWeek } from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";
import { Icon } from "./Icons";

type WeekFilter = "all" | "unlocked" | "completed" | "locked";

const PAGE_SIZE = 10;
const LECTURE_TYPES = new Set(["pdf", "txt", "md"]);

function isLectureFile(file: File) {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return LECTURE_TYPES.has(ext);
}

function toEnglish(text: string) {
  return text
    .replace(/Grundlagen:\s*Algorithmen und Datenstrukturen\s*\(IN0007\)/gi, "Algorithms and Data Structures")
    .replace(/Algorithmen und Datenstrukturen/gi, "Algorithms and Data Structures")
    .replace(/Suchstrukturen/gi, "Search structures");
}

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
  const { learnerId, roadmap, progress, loading, backendOnline, uploadLectureFiles } = usePeerQuest();
  const [filter, setFilter] = useState<WeekFilter>("all");
  const [page, setPage] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);

  const [slidesFile, setSlidesFile] = useState<File | null>(null);
  const [exerciseFile, setExerciseFile] = useState<File | null>(null);
  const [weekLabel, setWeekLabel] = useState("Week 2");
  const [theme, setTheme] = useState("Escape the Glitch Vault");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastGenerated, setLastGenerated] = useState<GeneratedChapterRecord | null>(null);

  const weeks = useMemo(() => roadmap?.weeks ?? [], [roadmap]);
  const visibleWeeks = useMemo(
    () => weeks.filter((wk) => (filter === "all" ? true : wk.status === filter)),
    [weeks, filter],
  );
  const pageCount = Math.max(1, Math.ceil(visibleWeeks.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageWeeks = visibleWeeks.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  useEffect(() => {
    setPage(0);
  }, [filter, weeks.length]);

  useEffect(() => {
    if (!uploadOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setUploadOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [uploadOpen]);

  const monsterDistance = roadmap?.monster_distance ?? 65;
  const escapedVault = roadmap?.escaped_vault ?? false;
  const completedMissions = roadmap?.completed_count ?? 0;
  const totalMissions = roadmap?.total_missions ?? 4;
  const completionPct = roadmap?.completion_pct ?? 0;

  const activeWeek = weeks.find((w) => !w.locked && w.missions.length > 0) ?? weeks[0] ?? null;
  const nextMission =
    activeWeek?.missions.find((m) => m.status === "unlocked") ??
    activeWeek?.missions[0] ??
    null;

  async function handleGenerateSubmit(event: FormEvent) {
    event.preventDefault();
    if (!slidesFile) {
      setUploadError("Select a .pdf, .txt, or .md lecture slide file first.");
      return;
    }
    if (!isLectureFile(slidesFile) || (exerciseFile && !isLectureFile(exerciseFile))) {
      setUploadError("Only .pdf, .txt, or .md files can be uploaded.");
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
      formData.append("week_label", weekLabel.trim() || "Week 2");
      formData.append("theme", theme.trim() || "Escape the Glitch Vault");
      formData.append("demo_mode", "false");

      const created = await uploadLectureFiles(formData);
      setLastGenerated(created);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function missionHref(week: RoadmapWeek): string {
    const next = week.missions.find((m) => m.status === "unlocked") ?? week.missions[0];
    if (!next) return "/quest";
    if (next.mission_type === "dreamer_boss") {
      return `/desk/${next.chapter_id}`;
    }
    return `/play?week=${week.week_number}&mission=${next.mission_id}&chapter=${next.chapter_id}`;
  }

  return (
    <div className="quest-page">
      <header className="quest-head">
        <div className="quest-copy">
          <h1 className="journey-title">
            Your Learning <em>Journey</em>
          </h1>
          <p className="quest-course clamp-1">{toEnglish(roadmap?.course ?? "Algorithms and Data Structures")}</p>
          <p className="quest-kicker">Quest. Reflect. Conquer.</p>
        </div>
        <div className="pills" aria-label="Live Adventure Telemetry">
          <span className="pill-btn">
            <Icon name="flame" size={14} /> {roadmap?.storyline_title ?? "Escape the Glitch Vault"}
          </span>
          <span className="pill-btn">
            <Icon name="bolt" size={14} /> {escapedVault ? "Escaped!" : `${monsterDistance}m safe lead`}
          </span>
          <span className="pill-btn">
            {completedMissions}/{totalMissions} Doors
          </span>
          <Link className="pill-btn" href="/progress">
            Full Progress
          </Link>
        </div>
      </header>

      <div className="journey-layout">
        <div className="stack-gap">
          <section className="chase-hud">
            <div className="chase-top">
              <div>
                <p className="eyebrow">{roadmap?.monster_name ?? "The Off-by-One Glitch Hound"}</p>
                <strong>
                  {escapedVault ? "Vault clear" : `${completionPct}% · ${monsterDistance}m / 100m`}
                </strong>
              </div>
              <Link className="primary" href={activeWeek ? missionHref(activeWeek) : "/quest"}>
                {nextMission ? "Continue" : "Open map"}
              </Link>
            </div>
            <div className="chase-track" aria-label="Glitch Hound escape distance">
              <div className="chase-fill" style={{ width: `${monsterDistance}%` }} />
            </div>
          </section>

          <div className="course-toolbar">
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
            <button type="button" className="primary add-course" onClick={() => setUploadOpen(true)}>
              Add lecture
            </button>
          </div>

          {loading && !roadmap ? (
            <section className="panel">
              <p className="muted">Syncing roadmap from AWS DynamoDB and FastAPI...</p>
            </section>
          ) : (
            <>
            <div className="chapter-grid">
              {pageWeeks.map((week) => {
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
                            <p className="eyebrow">Week {week.week_number}</p>
                            <h3 className="title-line" title={toEnglish(week.title)}>{toEnglish(week.title)}</h3>
                          </div>
                        </div>
                        <span className={`status ${statusClass}`}>
                          {week.status === "completed" ? "Completed" : week.locked ? "Locked" : "Unlocked"}
                        </span>
                      </div>
                      <p className="muted card-copy clamp-2">{toEnglish(week.subtitle)}</p>
                      <div className="meter-row">
                        <div className="bar">
                          <span style={{ width: `${weekPct}%` }} />
                        </div>
                        <span className="percent">
                          {week.missions.length ? `${weekDone}/${weekTotal} doors` : "Coming soon"}
                        </span>
                      </div>
                      <div className="card-action">
                        {!week.locked ? (
                          <Link className="primary" href={`/quest?week=${week.week_number}`}>
                            Open missions
                          </Link>
                        ) : (
                          <p className="muted">Upload slides to unlock.</p>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <nav className="pager" aria-label="Course pages">
              <button type="button" className="ghost" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                Previous
              </button>
              <span>
                {safePage + 1} / {pageCount}
              </span>
              <button type="button" className="ghost" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>
                Next
              </button>
            </nav>
            </>
          )}

          {uploadOpen ? (
          <div className="upload-modal" onClick={() => setUploadOpen(false)}>
          <section
            className="panel upload-box upload-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="spread">
              <div>
                <p className="kicker">Slide parser</p>
                <h2 id="upload-title">Upload lecture</h2>
                <p className="muted">PDF, TXT, or MD. Builds 4 doors.</p>
              </div>
              <button type="button" className="upload-close" aria-label="Close" onClick={() => setUploadOpen(false)}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <form className="stack-gap" onSubmit={handleGenerateSubmit}>
              <div className="grid-2">
                <div className="upload-field">
                  <label htmlFor="slides-file">Lecture slides</label>
                  <label className="file-picker">
                    <input
                      id="slides-file"
                      type="file"
                      accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        if (file && !isLectureFile(file)) {
                          e.target.value = "";
                          setSlidesFile(null);
                          setUploadError("Only .pdf, .txt, or .md files can be uploaded.");
                          return;
                        }
                        setUploadError(null);
                        setSlidesFile(file);
                      }}
                    />
                    <span className="file-name">{slidesFile?.name ?? "Choose a file"}</span>
                    <span className="file-ext">.pdf .txt .md</span>
                  </label>
                </div>
                <div className="upload-field">
                  <label htmlFor="exercise-file">Exercise sheet</label>
                  <label className="file-picker">
                    <input
                      id="exercise-file"
                      type="file"
                      accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        if (file && !isLectureFile(file)) {
                          e.target.value = "";
                          setExerciseFile(null);
                          setUploadError("Only .pdf, .txt, or .md files can be uploaded.");
                          return;
                        }
                        setUploadError(null);
                        setExerciseFile(file);
                      }}
                    />
                    <span className="file-name">{exerciseFile?.name ?? "Optional"}</span>
                    <span className="file-ext">.pdf .txt .md</span>
                  </label>
                </div>
              </div>

              <div className="grid-2">
                <div className="upload-field">
                  <label htmlFor="week-label">Chapter / Week Label</label>
                  <input
                    id="week-label"
                    type="text"
                    value={weekLabel}
                    placeholder="Week 2"
                    onChange={(e) => setWeekLabel(e.target.value)}
                    className="upload-input"
                  />
                </div>
                <div className="upload-field">
                  <label htmlFor="theme-name">Storyline Vault Theme</label>
                  <input
                    id="theme-name"
                    type="text"
                    value={theme}
                    placeholder="Escape the Glitch Vault"
                    onChange={(e) => setTheme(e.target.value)}
                    className="upload-input"
                  />
                </div>
              </div>

              {uploadError ? <p className="tag-chip is-red">{uploadError}</p> : null}

              <div className="upload-actions">
                <button type="submit" className="primary" disabled={uploading || !backendOnline}>
                  {uploading ? "Generating..." : "Generate chapter"}
                </button>
                <button type="button" className="ghost" onClick={() => setUploadOpen(false)}>
                  Close
                </button>
              </div>
            </form>

            {lastGenerated ? (
              <div className="panel" style={{ background: "#121024" }}>
                <div className="spread">
                  <strong>
                    Generated: {lastGenerated.storyline.chapter_title} ({lastGenerated.parsed_summary.slide_count} pages)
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
                  <Link className="primary" href="/quest?week=2">
                    Play Generated Chapter Now -&gt;
                  </Link>
                </div>
              </div>
            ) : null}
          </section>
          </div>
          ) : null}
        </div>

        <aside className="stack-gap">
          <section className="panel meet companion-bot">
            <CompanionBotSvg />
            <h2>
              Meet <em>Alex</em>
            </h2>
            <p className="muted">Teach Alex, then break the buggy code.</p>
            <Link className="primary wide" href={activeWeek ? missionHref(activeWeek) : "/quest"}>
              Enter Active Door -&gt;
            </Link>
            <Link className="ghost wide" href="/peer" style={{ display: "grid", placeItems: "center" }}>
              Chat with Alex Now
            </Link>
          </section>

          <section className="panel stack-gap">
            <div className="spread">
              <h2>Your Stats</h2>
              <span className="tag-chip">{roadmap?.learner.recommended_path === "fold_to_peer" ? "Path B" : "Path A"}</span>
            </div>
            <p className="muted">{roadmap?.learner.display_name ?? "Maya"}</p>
            <div className="meter-row">
              <span>Sessions Cleared</span>
              <strong>{progress?.sessions_completed ?? 0}</strong>
            </div>
            <div className="meter-row">
              <span>False-Positive Pins</span>
              <strong>{progress?.total_false_positives ?? 0}</strong>
            </div>
            <div className="meter-row">
              <span>Hints Used</span>
              <strong>{progress?.total_hints_used ?? 0}</strong>
            </div>
          </section>

          {roadmap?.dreamer_flaw_choice ? (
            <section className="panel stack-gap">
              <div className="spread">
                <h2>Dreamer&apos;s Next Trap</h2>
                <span className="tag-chip is-amber">{roadmap.dreamer_flaw_choice.source}</span>
              </div>
              <strong>{roadmap.dreamer_flaw_choice.next_chapter_title}</strong>
              <p className="muted">{roadmap.dreamer_flaw_choice.reason}</p>
              <ul className="recommend-list">
                {roadmap.dreamer_flaw_choice.based_on_mistakes.slice(0, 3).map((item) => (
                  <li key={item} style={{ fontSize: "0.8rem" }}>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
