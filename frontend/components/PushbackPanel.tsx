"use client";

import Link from "next/link";
import { debriefCopy, pushbackView } from "@/lib/content";
import { useSession } from "@/lib/session";

export function PushbackPanel() {
  const { state, dispatch, chapter } = useSession();
  if (!chapter || !state.counterexampleBroken) return null;
  const view = pushbackView(chapter, state.plainLanguage);
  return (
    <section className="card stack">
      <div>
        <h2>Alex argues back</h2>
        <p className="muted">Pick the sentence you can defend. The labels stay hidden until you choose.</p>
      </div>
      <blockquote className="peer-msg">{view.excuse}</blockquote>
      <div className="stack">
        {view.options.map((option) => {
          const chosen = state.pushbackAction === option.action;
          const tone = chosen
            ? option.action === "hold_firm"
              ? " is-hold"
              : option.action === "fold_to_peer"
                ? " is-fold"
                : " is-surface"
            : "";
          return (
            <button
              key={option.action}
              type="button"
              className={`choice${tone}`}
              disabled={state.pushbackAction !== null}
              onClick={() => dispatch({ type: "choosePushback", action: option.action })}
            >
              <span>{option.reply}</span>
              {chosen ? <small className="pill pill-neutral">{option.badge}</small> : null}
            </button>
          );
        })}
      </div>
      {state.pushbackAction ? (
        <div className="callout spread">
          <p>{debriefCopy(state.pushbackAction, state.plainLanguage)}</p>
          <Link className="btn btn-primary" href="/dream">
            Open the dream cycle
          </Link>
        </div>
      ) : null}
    </section>
  );
}
