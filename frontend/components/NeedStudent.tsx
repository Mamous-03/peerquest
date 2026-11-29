"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSession } from "@/lib/session";

export function NeedStudent({ children }: { children: ReactNode }) {
  const { ready, learner } = useSession();
  if (!ready) return <p className="wait wrap">Lighting the desk…</p>;
  if (!learner) {
    return (
      <section className="narrow">
        <div className="card stack">
          <p className="kicker">Tonight</p>
          <h1>Start your study session.</h1>
          <p>Join Maya and Alex at the study desk.</p>
          <Link className="btn btn-primary" href="/tonight">
            Go to tonight
          </Link>
        </div>
      </section>
    );
  }
  return children;
}
