"use client";

import Link from "next/link";
import { useState } from "react";
import { allChapters, profileCopy, roomCopy } from "@/lib/content";
import { isUnlocked } from "@/lib/engine";
import { useSession } from "@/lib/session";

export function MissionMap() {
  const { state, ready, learner } = useSession();
  const profile = profileCopy(state.learnerId);
  const [closedNote, setClosedNote] = useState<string | null>(null);
  const skills = Object.entries(state.mastery).slice(0, 3);

  return (
    <div className="grid-2 align-start">
      <ol className="map-list">
        {allChapters().map((chapter, index) => {
          const copy = roomCopy(chapter.slug);
          const open = ready && isUnlocked(state, chapter.slug);
          const cleared = state.roomsCleared.includes(chapter.slug);
          const status = !open ? "is-locked" : cleared ? "is-cleared" : "is-open";
          return (
            <li key={chapter.slug} className={`room ${status}`}>
              <span className="seal">{index + 1}</span>
              <article className="card stack">
                <div className="spread">
                  <p className="kicker">{chapter.difficulty}</p>
                  <span className={`pill ${cleared ? "pill-success" : open ? "pill-info" : "pill-neutral"}`}>
                    {cleared ? "Cleared" : open ? "Open" : "Closed"}
                  </span>
                </div>
                <h2>{chapter.room_name}</h2>
                <p>{copy?.blurb}</p>
                <p className="practice">{copy?.practices}</p>
                {!open ? (
                  <button type="button" className="btn btn-ghost" onClick={() => setClosedNote(chapter.slug)}>
                    Why is this closed?
                  </button>
                ) : !learner ? (
                  <Link className="btn btn-primary" href="/tonight">
                    Choose a student to enter
                  </Link>
                ) : (
                  <Link className="btn btn-primary" href={`/desk/${chapter.slug}`}>
                    Enter {chapter.room_name}
                  </Link>
                )}
                {closedNote === chapter.slug && copy ? <p className="muted">{copy.locked}</p> : null}
              </article>
            </li>
          );
        })}
      </ol>
      <aside className="card stack side-sticky">
        <p className="kicker">Tonight</p>
        <h2>{profile ? profile.short : "No student yet"}</h2>
        <p>22:00. Exam in two days. Week 5 of Algorithmen und Datenstrukturen.</p>
        <p className="muted">Teach Alex. The slide example is not enough.</p>
        {skills.length > 0 ? (
          <div className="stack">
            {skills.map(([name, value]) => (
              <div key={name}>
                <div className="spread">
                  <span>{name}</span>
                  <strong>{value}</strong>
                </div>
                <div className="bar">
                  <div className="bar-fill" style={{ width: `${value}%` }} />
                </div>
              </div>
            ))}
            <Link href="/mastery">All learning parameters</Link>
          </div>
        ) : (
          <Link className="btn btn-primary" href="/tonight">
            Start the night
          </Link>
        )}
      </aside>
    </div>
  );
}
