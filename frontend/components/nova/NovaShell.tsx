"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { usePeerQuest } from "@/lib/peerquest";
import { Icon } from "./Icons";

export function NovaShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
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
  const isMissionsPage = pathname === "/quest" || pathname === "/missions";
  const isProgressPage = pathname === "/progress";
  const showDemoStatus = !isMissionsPage && !isProgressPage;
  const missionsActive = isMissionsPage || ["/play", "/dream"].includes(pathname) || pathname.startsWith("/desk/");

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <div className={pathname === "/" ? "nova-app is-journey" : "nova-app"}>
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
          <ul className="nova-nav-list" role="list">
            <li>
              <Link
                href="/"
                className={pathname === "/" ? "nova-link is-active" : "nova-link"}
                aria-current={pathname === "/" ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                <Icon name="home" />
                My Quest
              </Link>
              <ul className="nova-subnav" role="list">
                <li>
                  <Link
                    href="/quest"
                    className={missionsActive ? "nova-link is-active" : "nova-link"}
                    aria-current={pathname === "/quest" ? "page" : missionsActive ? "location" : undefined}
                    onClick={() => setMenuOpen(false)}
                  >
                    <Icon name="target" />
                    Missions
                  </Link>
                </li>
              </ul>
            </li>
            <li>
              <Link
                href="/progress"
                className={isProgressPage ? "nova-link is-active" : "nova-link"}
                aria-current={isProgressPage ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                <Icon name="progress" />
                Progress &amp; Achievements
              </Link>
            </li>
          </ul>
        </nav>
      </aside>

      <div className="nova-main">
        <header className="nova-top">
          <div className="top-spacer" />

          <button
            type="button"
            className="reset-pill-btn"
            disabled={resetting || !backendOnline}
            onClick={() => void resetDemo()}
            title="Reset persisted DynamoDB mastery, unlocked doors, and Dreamer history for active learner"
          >
            {resetting ? "Resetting..." : "Reset Demo"}
          </button>

          {showDemoStatus ? (
            <>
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

              <span className="avatar-lg" title={roadmap?.learner.display_name ?? "Maya"}>
                MA
              </span>
            </>
          ) : null}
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
    </div>
  );
}
