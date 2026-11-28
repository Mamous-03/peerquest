"use client";

import { useSession } from "@/lib/session";

export function ReviewForm() {
  const { state, dispatch, chapter } = useSession();
  if (!chapter || state.pinnedLine === null || state.codeFixed) return null;
  return (
    <section className="card stack">
      <div className="spread">
        <h2>Red-pen review · line {state.pinnedLine}</h2>
        <span className={`pill ${state.pinVerified ? "pill-success" : "pill-info"}`}>
          {state.diagnosisQuality === "sharp" ? "Sharp" : state.diagnosisQuality === "vague" ? "Thin reason" : "Needs a reason"}
        </span>
      </div>
      <p>Name the idea, then say why the line fails. Alex will not accept a silent pin.</p>
      <div className="row" role="group" aria-label="Concept">
        {chapter.concept_tools.map((tool) => (
          <button
            key={tool}
            type="button"
            className={tool === state.selectedConcept ? "tag is-selected" : "tag"}
            onClick={() => dispatch({ type: "setConcept", concept: tool })}
            disabled={state.pinVerified}
            aria-pressed={tool === state.selectedConcept}
          >
            {tool}
          </button>
        ))}
      </div>
      <label className="field" htmlFor="reason">
        Why does this line fail?
        <textarea
          id="reason"
          value={state.reason}
          disabled={state.pinVerified}
          onChange={(event) => dispatch({ type: "setReason", reason: event.target.value })}
          placeholder="Name the case the slides skipped."
        />
      </label>
      <div className="spread">
        <div className="row">
          <button type="button" className="btn btn-tiny" disabled={state.pinVerified} onClick={() => dispatch({ type: "fillReason", kind: "strong" })}>
            Fill a precise reason
          </button>
          <button type="button" className="btn btn-tiny" disabled={state.pinVerified} onClick={() => dispatch({ type: "fillReason", kind: "vague" })}>
            Fill a vague guess
          </button>
        </div>
        <button type="button" className="btn btn-primary" disabled={state.pinVerified} onClick={() => dispatch({ type: "submitPin" })}>
          {state.pinVerified ? "Pin accepted" : "Submit pin"}
        </button>
      </div>
    </section>
  );
}
