"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { courseStats, samplePacks, student, type ChapterStatus, type CourseChapter } from "@/data/learning";
import { useStudy } from "@/lib/study";
import { ChapterGlyph, Icon } from "./Icons";

const filters: { id: "all" | ChapterStatus; label: string }[] = [
  { id: "all", label: "All Chapters" },
  { id: "progress", label: "In Progress" },
  { id: "completed", label: "Completed" },
  { id: "locked", label: "Locked" },
];

function firstSentence(excerpt: string) {
  const sentence = excerpt.split(/(?<=\.)\s/)[0] ?? excerpt;
  return sentence.length > 160 ? `${sentence.slice(0, 157)}…` : sentence;
}

function StatusMark({ status }: { status: ChapterStatus }) {
  if (status === "completed") {
    return (
      <svg className="status-mark" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="currentColor" />
        <path d="M4.7 8.15 6.9 10.35 11.35 5.7" fill="none" stroke="#08342c" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === "progress") {
    return (
      <svg className="status-mark" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6.15" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 4.7V8.15l2.15 1.35" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg className="status-mark" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3.4" y="7.1" width="9.2" height="6.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.45" />
      <path d="M5.4 7.1V5.45a2.6 2.6 0 0 1 5.2 0V7.1" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
    </svg>
  );
}

type Spire = { x: number; w: number; h: number; tip?: boolean };

function skylinePath(towers: Spire[], width = 480, ground = 168) {
  let d = `M0 ${ground}`;
  for (const tower of towers) {
    const top = ground - tower.h;
    const street = ground - 4;
    d += ` L${tower.x} ${street}`;
    if (tower.tip) {
      d += ` L${tower.x + tower.w / 2} ${top}`;
    } else {
      const lip = Math.min(8, tower.w * 0.2);
      d += ` L${tower.x + lip} ${top + lip} L${tower.x + lip} ${top} L${tower.x + tower.w - lip} ${top} L${tower.x + tower.w - lip} ${top + lip}`;
    }
    d += ` L${tower.x + tower.w} ${street}`;
  }
  return `${d} L${width} ${ground} Z`;
}

const farSpires: Spire[] = [
  { x: 0, w: 36, h: 42 },
  { x: 48, w: 18, h: 70, tip: true },
  { x: 78, w: 48, h: 50 },
  { x: 140, w: 14, h: 78, tip: true },
  { x: 168, w: 54, h: 46 },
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
      <g fill="#fff" opacity="0.8">
        <circle cx="28" cy="22" r="1.1" />
        <circle cx="86" cy="14" r="0.7" />
        <circle cx="140" cy="28" r="0.9" />
        <circle cx="210" cy="16" r="1.15" />
        <circle cx="268" cy="34" r="0.7" />
        <circle cx="318" cy="18" r="0.85" />
        <circle cx="430" cy="26" r="1" />
        <circle cx="462" cy="48" r="0.7" />
      </g>
      <circle cx="228" cy="36" r="22" fill={`url(#${moon})`} />
      <path fill="#6d4ca6" opacity="0.55" d={skylinePath(farSpires)} />
      <path fill="#160d30" d={skylinePath(nearSpires)} />
      <g fill="#f3d7a1" opacity="0.9">
        <rect x="132" y="92" width="2" height="3.2" rx="0.4" />
        <rect x="196" y="108" width="2" height="3" rx="0.4" />
        <rect x="258" y="96" width="2.2" height="3.4" rx="0.4" />
        <rect x="374" y="100" width="2" height="3" rx="0.4" />
      </g>
      <g fill="#7ef6e4" opacity="0.75">
        <rect x="55" y="78" width="1.6" height="2.6" rx="0.3" />
        <rect x="346" y="62" width="1.6" height="2.6" rx="0.3" />
      </g>
      <rect width="480" height="168" fill={`url(#${fade})`} />
    </svg>
  );
}

export function JourneyView() {
  const { course, chapter, courseMaterials, discussChapter } = useStudy();
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const stats = courseStats(course);
  const visible = useMemo(
    () => course.chapters.filter((item) => (filter === "all" ? true : item.status === filter)),
    [course, filter],
  );
  const featured = course.chapters.find((item) => item.status === "progress") ?? null;
  const headline = course.id === "algorithms"
    ? { percent: 45, line: "5 of 11 chapters completed" }
    : { percent: stats.percent, line: `${stats.completed} of ${stats.total} chapters completed` };
  const sources = courseMaterials.length
    ? courseMaterials
    : samplePacks.filter((pack) => pack.courseId === course.id).map((pack) => ({ id: pack.id, name: pack.name, excerpt: pack.excerpt }));
  const insight = sources[0];

  function openChapter(item: CourseChapter) {
    discussChapter(item.status === "locked" ? chapter.id : item.id);
  }

  return (
    <div className="quest-page">
      <header className="quest-head">
        <div className="quest-copy">
          <h1 className="journey-title">
            Your Learning <em>Journey</em>
          </h1>
          <p className="quest-course">{course.title}</p>
          <p className="quest-kicker">Quest, reflect, conquer</p>
        </div>
        <div className="pills" aria-label="Study stats">
          <span className="pill-btn">
            <Icon name="flame" size={14} /> {student.streakDays}-day streak
          </span>
          <span className="pill-btn">
            <Icon name="bolt" size={14} /> {student.xp.toLocaleString()} XP
          </span>
          <span className="pill-btn">Level {student.level}</span>
          <span className="avatar round" aria-label={student.name}>
            <Icon name="user" size={16} />
          </span>
        </div>
      </header>

      <div className="quest-banner" aria-hidden="true">
        <svg viewBox="0 0 640 88" preserveAspectRatio="xMidYMax meet">
          <path d="M0 70 L80 46 L140 62 L210 28 L280 58 L360 22 L430 50 L520 18 L640 54 L640 88 L0 88 Z" fill="#2a2158" />
          <path d="M0 78 L120 58 L200 74 L300 40 L390 66 L500 36 L640 62 L640 88 L0 88 Z" fill="#3b2d78" />
          <circle cx="560" cy="24" r="16" fill="#7c5cff" opacity="0.85" />
          <path d="M300 40 v-16" stroke="#e9d5ff" strokeWidth="2" />
          <path d="M300 24 l8 5 -8 2z" fill="#e9d5ff" />
        </svg>
      </div>

      <div className="journey-layout">
        <div className="stack-gap">
          <section className="progress-panel course-progress">
            <span className="chapter-icon is-soft">
              <Icon name="stacks" />
            </span>
            <div className="course-progress-copy">
              <strong>Course Progress</strong>
              <p className="muted">{headline.line}</p>
            </div>
            <div className="bar course-bar" aria-hidden="true">
              <span style={{ width: `${headline.percent}%` }} />
            </div>
            <strong className="course-percent">{headline.percent}%</strong>
          </section>

          <div className="filters" role="tablist" aria-label="Filter chapters">
            {filters.map((item) => {
              const count = item.id === "all" ? stats.total : course.chapters.filter((chapterItem) => chapterItem.status === item.id).length;
              return (
                <button key={item.id} type="button" className={filter === item.id ? "filter is-on" : "filter"} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
                  {item.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="chapter-grid">
            {visible.map((item) => {
              const isFeatured = featured?.id === item.id;
              return (
                <article key={item.id} className={`chapter-card is-${item.status}${isFeatured ? " is-featured" : ""}`}>
                  <button type="button" className="chapter-hit" onClick={() => openChapter(item)}>
                    <div className="chapter-banner">
                      <ChapterSkyline id={item.id} />
                    </div>
                    <div className="chapter-body">
                      <div className="chapter-top">
                        <div className="chapter-id">
                          <ChapterGlyph icon={item.icon} />
                          <div className="chapter-copy">
                            <p className="eyebrow">Chapter {item.index}</p>
                            <h3>{item.title}</h3>
                          </div>
                        </div>
                        <span className={`status ${item.status}`}>
                          <StatusMark status={item.status} />
                          {item.status === "completed" ? "Completed" : item.status === "progress" ? "In Progress" : "Locked"}
                        </span>
                      </div>
                      <p className="muted">{item.summary}</p>
                      <div className="meter-row">
                        <div className={`bar ${item.status === "completed" ? "green" : ""}`} aria-hidden="true">
                          <span style={{ width: `${item.progress}%` }} />
                        </div>
                        <span className="percent">{item.progress}%</span>
                      </div>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>

          <section className="insight-grid">
            <article className="panel">
              <p className="eyebrow">From your materials</p>
              <h2>Important insight</h2>
              {insight ? (
                <>
                  <p className="source-name">{insight.name}</p>
                  <p>{firstSentence(insight.excerpt)}</p>
                </>
              ) : (
                <p className="muted">Upload this course’s slides or notes and Alex will pull the line that matters.</p>
              )}
              <Link className="text-btn" href="/peer">
                Discuss this with Alex
              </Link>
            </article>
            <article className="panel">
              <p className="eyebrow">Recommended</p>
              <h2>Next activity</h2>
              <p>
                {featured
                  ? `Stay with ${featured.title}. One question from your notes is worth more than another full reread.`
                  : "Pick the open chapter and ask Alex for a single check question."}
              </p>
              <ol className="recommend-list">
                <li>Continue {featured?.title ?? chapter.title}</li>
                <li>Explain one line from your notes in your own words</li>
                <li>Stop when you can teach that line back</li>
              </ol>
            </article>
          </section>
        </div>

        <aside className="rail">
          <section className="panel meet">
            <div className="robot" aria-hidden="true">
              <svg width="78" height="78" viewBox="0 0 78 78" fill="none">
                <circle cx="39" cy="40" r="28" fill="#241b45" />
                <rect x="22" y="24" width="34" height="30" rx="14" fill="#efeaff" />
                <circle cx="32" cy="37" r="3.2" fill="#2a2148" />
                <circle cx="46" cy="37" r="3.2" fill="#2a2148" />
                <path d="M33 46c2.2 2 9.8 2 12 0" stroke="#7c5cff" strokeWidth="2" strokeLinecap="round" />
                <path d="M54 28c8 1 14 8 14 16" stroke="#c4b5fd" strokeWidth="3" strokeLinecap="round" />
                <circle cx="66" cy="20" r="6" fill="#ddd6fe" />
              </svg>
            </div>
            <h2>
              Meet <em>Alex</em>
            </h2>
            <p className="muted">Your AI learning peer. Ask questions, get explanations and challenge yourself!</p>
            <Link className="primary wide" href="/peer">
              Chat with Alex →
            </Link>
          </section>
          <section className="panel achievement-card">
            <h2>Recent Achievement</h2>
            <div className="achieve-row">
              <span className="badge-shield" aria-hidden="true">
                <Icon name="trophy" size={18} />
              </span>
              <div>
                <strong>Algorithm Explorer</strong>
                <p className="muted">Completed {headline.line.startsWith("5") ? "5 chapters" : `${stats.completed} chapters`}!</p>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
