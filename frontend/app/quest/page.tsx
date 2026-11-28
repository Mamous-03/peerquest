"use client";

import Link from "next/link";
import { useStudy } from "@/lib/study";
import { ChapterGlyph } from "@/components/nova/Icons";

export default function QuestPage() {
  const { course, discussChapter } = useStudy();
  return (
    <div className="stack-gap">
      <header className="quest-head">
        <div className="quest-copy">
          <h1 className="journey-title">Missions</h1>
          <p className="quest-course">{course.title}</p>
        </div>
      </header>
      <div className="chapter-grid">
        {course.chapters.map((item) => (
          <article key={item.id} className={`chapter-card is-${item.status}`}>
            <div className="chapter-top">
              <div className="chapter-id">
                <ChapterGlyph icon={item.icon} />
                <div>
                  <p className="eyebrow">Chapter {item.index}</p>
                  <h3>{item.title}</h3>
                </div>
              </div>
              <span className={`status ${item.status}`}>{item.status === "locked" ? "Locked" : item.status === "completed" ? "Completed" : "In Progress"}</span>
            </div>
            <p className="muted">{item.summary}</p>
            <Link className="primary" href="/peer" onClick={() => discussChapter(item.id)}>
              {item.status === "locked" ? "Preview with Alex" : "Open mission"}
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
