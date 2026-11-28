"use client";

import Link from "next/link";
import { courses, courseStats } from "@/data/learning";
import { useStudy } from "@/lib/study";

const rooms = [
  { href: "/desk/binary_search_vault", title: "Binary Search Vault", copy: "Teach a confident classmate why a one-element array breaks the loop." },
  { href: "/desk/insertion_sort_gate", title: "Insertion Sort Gate", copy: "A new minimum has to be allowed to reach index 0." },
  { href: "/desk/pushback_drill", title: "Pushback Drill", copy: "Keep your reason when the peer offers a polished excuse." },
];

export function ChallengesView() {
  return (
    <div className="stack-gap">
      <header className="journey-head">
        <div>
          <h1 className="journey-title">Challenge Arena</h1>
          <p>Three rooms where you teach the flawed classmate instead of asking for the answer.</p>
        </div>
      </header>
      <div className="challenge-grid">
        {rooms.map((room, index) => (
          <Link key={room.href} href={room.href} className="panel challenge-card">
            <p className="eyebrow">Room {index + 1}</p>
            <h3>{room.title}</h3>
            <p className="muted">{room.copy}</p>
          </Link>
        ))}
      </div>
      <Link href="/missions" className="ghost" style={{ width: "fit-content", display: "inline-grid", placeItems: "center" }}>
        Open the mission map
      </Link>
    </div>
  );
}

export function ProgressView() {
  const { state } = useStudy();
  return (
    <div className="stack-gap">
      <header className="journey-head">
        <div>
          <h1 className="journey-title">Progress</h1>
          <p>Chapter bars from the course script, plus the files and conversation saved on this browser.</p>
        </div>
      </header>
      {courses.map((course) => {
        const stats = courseStats(course);
        return (
          <section key={course.id} className="panel stack-gap">
            <div className="progress-row">
              <h2>{course.title}</h2>
              <strong>{stats.percent}%</strong>
            </div>
            <div className="bar" aria-hidden="true">
              <span style={{ width: `${stats.percent}%` }} />
            </div>
            {course.chapters.map((chapter) => (
              <div key={chapter.id} className="progress-row">
                <span>
                  {chapter.index}. {chapter.title}
                </span>
                <span className="percent">{chapter.progress}%</span>
              </div>
            ))}
          </section>
        );
      })}
      <p className="muted">
        {state.messages.length} messages with Alex · {state.materials.length} uploaded file{state.materials.length === 1 ? "" : "s"}.
      </p>
    </div>
  );
}

export function AchievementsView() {
  const { state } = useStudy();
  const items = [
    { title: "Seven-day streak", copy: "You opened the desk seven days running.", on: true },
    { title: "First course open", copy: "Algorithms & Data Structures is on your journey.", on: true },
    { title: "Talked with Alex", copy: "A real conversation, not a one-line answer.", on: state.chatStarted },
    { title: "Brought your own materials", copy: "Alex can use a file you uploaded.", on: state.materials.length > 0 },
    { title: "Taught the classmate", copy: "Finish a challenge room by holding a reason.", on: false },
  ];
  return (
    <div className="stack-gap">
      <header className="journey-head">
        <div>
          <h1 className="journey-title">Achievements</h1>
          <p>Small marks for showing up and for bringing your own course into the chat.</p>
        </div>
      </header>
      <div className="achieve-grid">
        {items.map((item) => (
          <article key={item.title} className="panel achieve">
            <p className={`status ${item.on ? "completed" : "locked"}`}>{item.on ? "Unlocked" : "Locked"}</p>
            <h3>{item.title}</h3>
            <p className="muted">{item.copy}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
