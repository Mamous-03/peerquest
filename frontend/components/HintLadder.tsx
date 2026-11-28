"use client";

import { useSession } from "@/lib/session";

export function HintLadder() {
  const { state, dispatch, chapter } = useSession();
  if (!chapter) return null;
  const hints = chapter.hint_ladder.slice(0, state.hintsRevealed);
  const done = state.hintsRevealed >= chapter.hint_ladder.length;
  return (
    <section className="card stack">
      <div className="spread">
        <div>
          <h2>Hint ladder</h2>
          <p className="muted">
            {state.hintsRevealed}/3 shown. Take the next one only if you are stuck. It will not name the edit.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" disabled={done} onClick={() => dispatch({ type: "revealHint" })}>
          {done ? "All hints open" : "Next hint"}
        </button>
      </div>
      {hints.length === 0 ? (
        <p className="muted">No hint yet. Read the draft first.</p>
      ) : (
        <ol className="hint-list">
          {hints.map((hint) => (
            <li key={hint.step}>
              <strong>{hint.title}. </strong>
              {hint.text}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
