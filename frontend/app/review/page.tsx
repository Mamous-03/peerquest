"use client";

import { useState } from "react";
import { NeedStudent } from "@/components/NeedStudent";
import { narrative, profileCopy } from "@/lib/content";
import { confidenceScore } from "@/lib/engine";
import { useSession } from "@/lib/session";

export default function ReviewPage() {
  return (
    <NeedStudent>
      <ReviewBody />
    </NeedStudent>
  );
}

function ReviewBody() {
  const { state, dispatch } = useSession();
  const [note, setNote] = useState("");
  const score = confidenceScore(state);
  const outcome = state.pushbackAction ?? state.settled?.action ?? null;
  const feedbackKey = outcome ?? (state.roomsCleared.length ? "hold_firm" : "none");
  const profile = profileCopy(state.learnerId);
  const enjoy = narrative.enjoyLabels[state.reflection.enjoyment - 1] ?? narrative.enjoyLabels[2];
  const checks = [
    { label: "Found the flawed line", done: state.pinVerified || state.roomsCleared.length > 0 || outcome !== null },
    { label: "Broke the draft with an input", done: state.counterexampleBroken || state.roomsCleared.length > 0 || outcome !== null },
    { label: "Kept the reason when Alex argued", done: outcome === "hold_firm" },
    { label: "Wrote a reflection", done: state.reflection.submitted },
  ];

  function save() {
    const fields = [state.reflection.belief, state.reflection.proof, state.reflection.almostFolded, state.reflection.mondayLine];
    if (!fields.some((field) => field.trim())) {
      setNote("Write one sentence. A short one counts.");
      return;
    }
    setNote("");
    dispatch({ type: "submitReflection" });
  }

  return (
    <div className="wrap stack page-gap">
      <div className="stack">
        <p className="kicker">After the night</p>
        <h1 className="display">A note you could show a tutor.</h1>
        <p className="lede">
          This is not an official grade. It is your confidence to attempt Monday’s question, plus the reflection the course asks for.
        </p>
      </div>
      <div className="grid-2 align-start">
        <section className="card stack">
          <h2>Confidence to attempt the question</h2>
          <div className="grid-2">
            <div>
              <p className="muted">Opened the slides</p>
              <strong>{score.before} / 10</strong>
              <div className="bar">
                <div className="bar-fill" style={{ width: `${score.before * 10}%` }} />
              </div>
            </div>
            <div>
              <p className="muted">After this night</p>
              <strong>{score.after} / 10</strong>
              <div className="bar">
                <div className="bar-fill" style={{ width: `${score.after * 10}%` }} />
              </div>
            </div>
          </div>
          <p>{score.label}</p>
        </section>
        <section className="card stack">
          <h2>Subject-style feedback</h2>
          <p>{narrative.feedback[feedbackKey]}</p>
          <div>
            {checks.map((item) => (
              <div key={item.label} className="check">
                <span>{item.label}</span>
                <span className={`pill ${item.done ? "pill-success" : "pill-neutral"}`}>{item.done ? "Yes" : "Not yet"}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="card stack">
        <div className="spread">
          <div>
            <h2>Active reflection</h2>
            <p className="muted">{profile ? `${profile.short}, ` : ""}write what you would actually say in class.</p>
          </div>
          <button type="button" className="btn btn-ghost" disabled={!outcome} onClick={() => dispatch({ type: "draftReflection" })}>
            Draft from this room
          </button>
        </div>
        <label className="field" htmlFor="belief">
          What did Alex believe that was wrong?
          <textarea id="belief" value={state.reflection.belief} onChange={(event) => dispatch({ type: "setReflection", field: "belief", value: event.target.value })} />
        </label>
        <label className="field" htmlFor="proof">
          Which input proved it?
          <textarea id="proof" value={state.reflection.proof} onChange={(event) => dispatch({ type: "setReflection", field: "proof", value: event.target.value })} />
        </label>
        <label className="field" htmlFor="fold">
          Where did you almost agree too quickly?
          <textarea id="fold" value={state.reflection.almostFolded} onChange={(event) => dispatch({ type: "setReflection", field: "almostFolded", value: event.target.value })} />
        </label>
        <label className="field" htmlFor="monday">
          One sentence you could say on Monday
          <textarea id="monday" value={state.reflection.mondayLine} onChange={(event) => dispatch({ type: "setReflection", field: "mondayLine", value: event.target.value })} />
        </label>
        <label className="field" htmlFor="enjoy">
          Compared with rereading the slides: {enjoy}
          <input
            id="enjoy"
            type="range"
            min={1}
            max={5}
            value={state.reflection.enjoyment}
            onChange={(event) => dispatch({ type: "setEnjoyment", value: Number(event.target.value) })}
          />
        </label>
        <div className="spread">
          <p className="muted">{note || (state.reflection.submitted ? "Saved on this desk." : "Nothing saved yet.")}</p>
          <button type="button" className="btn btn-primary" onClick={save}>
            Save reflection
          </button>
        </div>
      </section>
      <p className="muted">
        Maya’s demo profile starts careful on edges. Jonas’s starts quick, and more likely to agree when a peer sounds sure. The next room follows the reply you chose.
      </p>
    </div>
  );
}
