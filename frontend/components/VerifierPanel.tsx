"use client";

import { guardrailCopy } from "@/lib/content";
import { useSession } from "@/lib/session";

export function VerifierPanel() {
  const { state, dispatch, chapter } = useSession();
  if (!chapter || !state.pinVerified) return null;
  const result = state.lastVerifier;
  let tone = "";
  let title = "";
  if (result && !result.valid) {
    tone = "is-block";
    title = "Check the input";
  } else if (result && state.codeFixed && result.passed) {
    tone = "is-pass";
    title = "Updated draft passes";
  } else if (result?.bugConfirmed) {
    tone = "is-break";
    title = "This input breaks the draft";
  } else if (result?.passed) {
    tone = "is-block";
    title = "This input still passes";
  }

  return (
    <section className="card stack">
      <div className="spread">
        <div>
          <h2>Proof bench</h2>
          <p className="muted">A real run, not Alex’s opinion. Alex cannot agree while the draft still passes.</p>
        </div>
        <span className="pill pill-neutral">{result ? `${result.steps} steps` : "Ready"}</span>
      </div>
      <div className="row">
        {chapter.presets.map((preset, index) => (
          <button key={preset.label} type="button" className="btn btn-tiny" onClick={() => dispatch({ type: "applyPreset", index })}>
            {preset.label}
          </button>
        ))}
      </div>
      <div className={chapter.requires_target ? "input-grid" : "input-grid single"}>
        <label className="field" htmlFor="array-input">
          List
          <input
            id="array-input"
            className="mono"
            value={state.arrayText}
            onChange={(event) => dispatch({ type: "setArray", value: event.target.value })}
          />
        </label>
        {chapter.requires_target ? (
          <label className="field" htmlFor="target-input">
            Target
            <input
              id="target-input"
              className="mono"
              value={state.targetText}
              onChange={(event) => dispatch({ type: "setTarget", value: event.target.value })}
            />
          </label>
        ) : null}
      </div>
      <div className="spread">
        <p className="muted">Try the slide’s example, then a case it never shows.</p>
        <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: "runVerifier" })}>
          Run
        </button>
      </div>
      {result ? (
        <div className={`verify ${tone}`}>
          <strong>{title}</strong>
          {result.error ? <p>{result.error}</p> : null}
          {result.valid ? (
            <div className="io-grid">
              <div className="io">
                <span>Alex</span>
                <strong>{result.actualText}</strong>
              </div>
              <div className="io">
                <span>Correct</span>
                <strong>{result.expectedText}</strong>
              </div>
            </div>
          ) : null}
          {result.passed && !state.codeFixed ? <p>{guardrailCopy(state.plainLanguage)}</p> : null}
          {result.trace.length > 0 ? (
            <pre className="trace">{result.trace.join("\n")}</pre>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
