"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { profileCopy } from "@/lib/content";
import { useSession } from "@/lib/session";
import { GlossaryDialog } from "./GlossaryDialog";

export function AppHeader() {
  const pathname = usePathname();
  const { state, dispatch, ready, learner } = useSession();
  const profile = profileCopy(state.learnerId);
  const deskHref = ready && learner ? `/desk/${state.chapterSlug}` : "/tonight";
  const links = [
    { href: "/tonight", label: "Tonight" },
    { href: "/missions", label: "Missions" },
    { href: deskHref, label: "Desk", match: "/desk" },
    { href: "/dream", label: "Dream" },
    { href: "/mastery", label: "Mastery" },
    { href: "/review", label: "Review" },
  ];

  return (
    <header className="header">
      <div className="wrap header-inner">
        <Link className="brand" href="/">
          <img src="/peerquest-logo.png" alt="PeerQuest" className="brand-logo" />
        </Link>
        <nav className="nav" aria-label="Primary">
          {links.map((link) => {
            const active = link.match ? pathname.startsWith(link.match) : pathname === link.href;
            return (
              <Link key={link.label} href={link.href} className={active ? "nav-link is-active" : "nav-link"} aria-current={active ? "page" : undefined}>
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="header-tools">
          <span className="chip hide-sm">Exam in 2 days</span>
          <Link className="chip" href="/tonight">
            {ready ? profile?.short ?? "Choose student" : "…"}
          </Link>
          <button
            type="button"
            className={state.plainLanguage ? "btn btn-ghost is-on" : "btn btn-ghost"}
            aria-pressed={state.plainLanguage}
            onClick={() => dispatch({ type: "togglePlain" })}
          >
            Clearer English
          </button>
          <GlossaryDialog />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              if (window.confirm("Clear this night and start again?")) dispatch({ type: "resetAll" });
            }}
          >
            Reset
          </button>
        </div>
      </div>
    </header>
  );
}
