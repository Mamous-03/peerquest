"use client";

import { roomCopy } from "@/lib/content";
import { useSession } from "@/lib/session";
import { CodeCanvas } from "./CodeCanvas";
import { HintLadder } from "./HintLadder";
import { LoopStrip } from "./LoopStrip";
import { PeerRail } from "./PeerRail";
import { PushbackPanel } from "./PushbackPanel";
import { ReviewForm } from "./ReviewForm";
import { VerifierPanel } from "./VerifierPanel";

export function DeskExperience() {
  const { state, dispatch, chapter } = useSession();
  if (!chapter) return null;
  const copy = roomCopy(chapter.slug);
  let status = "Draft · Alex is sure";
  let tone = "pill-warn";
  if (state.codeFixed) {
    status = "Updated · test passes";
    tone = "pill-success";
  } else if (state.counterexampleBroken) {
    status = "Broken by a test";
    tone = "pill-danger";
  } else if (state.pinVerified) {
    status = "Line accepted · needs a failing input";
    tone = "pill-info";
  } else if (state.pinnedLine) {
    status = `Line ${state.pinnedLine} marked`;
    tone = "pill-warn";
  }

  return (
    <div className="stack">
      <section className="card spread">
        <div className="stack">
          <p className="kicker">{chapter.difficulty}</p>
          <h1>{chapter.room_name}</h1>
          <p>{chapter.goal}</p>
          {copy ? <p className="practice">{copy.practices}</p> : null}
          <p className="muted">Tonight you are the one who speaks. Alex will not fill the silence.</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: "replayRoom" })}>
          Replay room
        </button>
      </section>
      <LoopStrip />
      <HintLadder />
      <div className="desk-grid">
        <div className="desk-main stack">
          <section className="card stack">
            <div className="spread">
              <div>
                <h2>Alex’s draft</h2>
                <p className="muted">Click the line you do not trust.</p>
              </div>
              <span className={`pill ${tone}`}>{status}</span>
            </div>
            <CodeCanvas />
          </section>
          <ReviewForm />
          <VerifierPanel />
          <PushbackPanel />
        </div>
        <PeerRail />
      </div>
    </div>
  );
}
