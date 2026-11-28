"use client";

import { useSession } from "@/lib/session";

export function CodeCanvas() {
  const { state, dispatch, chapter } = useSession();
  if (!chapter) return null;
  const locked = state.pinVerified || state.codeFixed;
  return (
    <div className="code-sheet" role="group" aria-label="Alex's draft">
      {chapter.code_lines.map((line, index) => {
        const lineNo = index + 1;
        const pinned = state.pinnedLine === lineNo;
        const fixed = state.codeFixed && lineNo === chapter.bug_line;
        return (
          <button
            key={lineNo}
            type="button"
            className={`code-line${pinned ? " is-pinned" : ""}${fixed ? " is-fixed" : ""}`}
            onClick={() => dispatch({ type: "pinLine", line: lineNo })}
            disabled={locked}
            aria-pressed={pinned}
          >
            <span className="line-no">{lineNo}</span>
            <span className="line-text">{fixed ? chapter.fixed_line_text : line}</span>
            {fixed ? <span className="line-tag">Fixed</span> : pinned ? <span className="line-tag">Pinned</span> : null}
          </button>
        );
      })}
    </div>
  );
}
