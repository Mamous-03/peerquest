"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { courses, student } from "@/data/learning";
import { useStudy } from "@/lib/study";
import { Icon } from "./Icons";

const links = [
  { href: "/", label: "My Quest", icon: "home" },
  { href: "/quest", label: "Missions", icon: "target" },
  { href: "/peer", label: "AI Peer", icon: "chat" },
  { href: "/challenges", label: "Challenges", icon: "gamepad" },
  { href: "/progress", label: "Progress", icon: "progress" },
  { href: "/achievements", label: "Achievements", icon: "trophy" },
];

export function NovaShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { course, setCourse, state } = useStudy();
  const [bell, setBell] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const xpWidth = Math.round((student.xp / student.xpNext) * 100);

  const isPeer = pathname === "/peer";

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <div className={pathname === "/" ? "nova-app is-journey" : isPeer ? "nova-app is-peer" : "nova-app"}>
      <aside className={menuOpen ? "nova-side is-open" : "nova-side"}>
        <div className="nova-bar">
          <Link href="/" className="nova-brand">
            <img src="/peerquest-logo.png" alt="PeerQuest" className="brand-logo" />
          </Link>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={menuOpen}
            aria-controls="learning-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              {menuOpen ? (
                <path d="M4 4l10 10M14 4L4 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              ) : (
                <path d="M3 5h12M3 9h12M3 13h12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>
        <nav id="learning-nav" className="nova-nav" aria-label="Learning space">
          {links.map((link) => {
            const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
            return (
              <Link key={link.href} href={link.href} className={active ? "nova-link is-active" : "nova-link"} aria-current={active ? "page" : undefined} onClick={() => setMenuOpen(false)}>
                <Icon name={link.icon} />
                {link.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="nova-main">
        <header className="nova-top">
          <div className="course-switch">
            <span className="course-code">{course.code.slice(0, 2)}</span>
            <div>
              <label htmlFor="course">Current course</label>
              <select id="course" value={course.id} onChange={(event) => setCourse(event.target.value)}>
                {courses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="top-spacer" />
          <div className="level-pill" aria-label={`Level ${student.level}, ${student.xp} of ${student.xpNext} XP`}>
            <b>LVL {student.level}</b>
            <span className="xp-track">
              <span style={{ width: `${xpWidth}%` }} />
            </span>
            <small>
              {student.xp.toLocaleString()} / {student.xpNext.toLocaleString()} XP
            </small>
          </div>
          <button type="button" className="icon-btn" aria-expanded={bell} aria-label="Notifications" onClick={() => setBell((open) => !open)}>
            <Icon name="bell" />
            {bell ? (
              <span className="bell-pop">
                {state.materials.length
                  ? `${state.materials.length} course file${state.materials.length === 1 ? "" : "s"} saved on this browser.`
                  : "No new grades. Upload your course pack when you want Alex to use it."}
              </span>
            ) : null}
          </button>
          <span className="avatar-lg" aria-label={student.name}>
            {student.initials}
          </span>
        </header>
        <div className="nova-content" id="content">
          {children}
        </div>
      </div>
        {pathname !== "/peer" && pathname !== "/" ? (
        <Link href="/peer" className="ask-fab">
          <span className="nova-mark">
            <Icon name="peer" size={16} />
          </span>
          <span>
            <b>Ask Alex</b>
            <small>Your AI learning companion</small>
          </span>
        </Link>
      ) : null}
    </div>
  );
}
