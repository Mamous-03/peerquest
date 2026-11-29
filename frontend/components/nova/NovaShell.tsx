"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { LearnerId } from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";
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
  const {
    learnerId,
    setLearnerId,
    health,
    roadmap,
    notes,
    backendOnline,
    error,
    resetting,
    resetDemo,
    refreshAll,
  } = usePeerQuest();

  const [bell, setBell] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const isPeer = pathname === "/peer";
  const initials = learnerId === "student_b" ? "JO" : "MA";
  const monsterDistance = roadmap?.monster_distance ?? 65;
  const escapedVault = roadmap?.escaped_vault ?? false;
  const completedCount = roadmap?.completed_count ?? 0;
  const totalMissions = roadmap?.total_missions ?? 4;

  const stackLabel = !backendOnline
    ? "Backend Offline (:8000)"
    : `${health?.llm_provider === "openrouter" ? "OpenRouter" : "Bedrock Nova"} · ${
        health?.storage_mode === "dynamodb" ? "DynamoDB" : "Memory"
      } · ${health?.s3_ready ? "S3" : "Local"}`;

  function isCurrent(href: string) {
    if (href === "/") return pathname === "/";
    if (href === "/quest") {
      return pathname.startsWith("/quest") || pathname.startsWith("/missions") || pathname.startsWith("/play");
    }
    if (href === "/challenges") {
      return pathname.startsWith("/challenges") || pathname.startsWith("/desk") || pathname.startsWith("/dream");
    }
    return pathname.startsWith(href);
  }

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
            const active = isCurrent(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={active ? "nova-link is-active" : "nova-link"}
                aria-current={active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                <Icon name={link.icon} />
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="side-dreamer-box">
          <p className="nova-kicker">Glitch Hound Lead</p>
          <div className="side-chase-row">
            <strong>{escapedVault ? "Vault Escaped!" : `${monsterDistance}m safe lead`}</strong>
            <span>{completedCount}/{totalMissions} doors</span>
          </div>
          <div className="bar">
            <span style={{ width: `${monsterDistance}%` }} />
          </div>
        </div>
      </aside>

      <div className="nova-main">
        <header className="nova-top">
          <div className="course-switch">
            <span className="course-code">IN</span>
            <div>
              <label htmlFor="learner-select">Active Demo Learner</label>
              <select
                id="learner-select"
                value={learnerId}
                onChange={(event) => setLearnerId(event.target.value as LearnerId)}
              >
                <option value="student_a">Maya (Path A · Confident Debugger)</option>
                <option value="student_b">Jonas (Path B · Pushback Risk)</option>
              </select>
            </div>
          </div>

          <div className="top-spacer" />

          <div className={backendOnline ? "stack-pill is-online" : "stack-pill is-offline"} title={error ?? stackLabel}>
            <span className="pulse-dot" aria-hidden="true" />
            <span>{stackLabel}</span>
          </div>

          <div className={escapedVault ? "level-pill is-escaped" : "level-pill"}>
            <b>{escapedVault ? "ESCAPED" : `${monsterDistance}m LEAD`}</b>
            <span className="xp-track">
              <span style={{ width: `${roadmap?.completion_pct ?? 0}%` }} />
            </span>
            <small>{completedCount}/{totalMissions} Doors</small>
          </div>

          <button
            type="button"
            className="reset-pill-btn"
            disabled={resetting || !backendOnline}
            onClick={() => void resetDemo()}
            title="Reset persisted DynamoDB mastery, unlocked doors, and Dreamer history for active learner"
          >
            {resetting ? "Resetting..." : "Reset Demo"}
          </button>

          <button
            type="button"
            className="icon-btn"
            aria-expanded={bell}
            aria-label="Live backend notifications"
            onClick={() => setBell((open) => !open)}
          >
            <Icon name="bell" />
            {bell ? (
              <span className="bell-pop">
                {backendOnline ? (
                  <>
                    <strong>Live AWS Connected</strong>
                    <br />
                    {notes?.total_notes ?? 0} notes stored ({notes?.storage_backend ?? "s3"}).{" "}
                    {roadmap?.generated_chapters?.length ?? 0} generated week(s).
                  </>
                ) : (
                  <>
                    <strong>Backend Offline</strong>
                    <br />
                    Start FastAPI on port 8000, then click retry below.
                    <button
                      type="button"
                      className="chip-btn"
                      style={{ marginTop: 8 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        void refreshAll();
                      }}
                    >
                      Retry Connection
                    </button>
                  </>
                )}
              </span>
            ) : null}
          </button>

          <span className="avatar-lg" title={roadmap?.learner.display_name ?? learnerId}>
            {initials}
          </span>
        </header>

        {!backendOnline && error ? (
          <div className="backend-alert" role="alert">
            <span>{error}</span>
            <button type="button" className="chip-btn" onClick={() => void refreshAll()}>
              Reconnect
            </button>
          </div>
        ) : null}

        <div className="nova-content" id="content">
          {children}
        </div>
      </div>

      {pathname !== "/peer" && pathname !== "/" ? (
        <Link href="/peer" className="ask-fab">
          <span className="avatar">AL</span>
          <span>
            <b>Ask Alex</b>
            <small>Live Bedrock AI Peer</small>
          </span>
        </Link>
      ) : null}
    </div>
  );
}
