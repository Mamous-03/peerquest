"use client";

import { useEffect, useRef, useState } from "react";
import { glossary } from "@/lib/content";

export function GlossaryDialog() {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
        Slide words
      </button>
      {open ? (
        <div className="drawer-back" onClick={() => setOpen(false)}>
          <div
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="slide-words-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="spread">
              <div>
                <p className="kicker">For non-native speakers</p>
                <h2 id="slide-words-title">Words from the slides</h2>
              </div>
              <button ref={closeRef} type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <p className="muted">Short English first. The German word is the one from the lecture.</p>
            <div className="stack">
              {glossary.map((item) => (
                <article key={item.term} className="trace-item">
                  <div className="spread">
                    <strong>{item.term}</strong>
                    <span className="pill pill-neutral">{item.lectureDe}</span>
                  </div>
                  <p>{item.plain}</p>
                  <p className="muted">{item.why}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
