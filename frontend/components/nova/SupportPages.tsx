"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { deleteNote, uploadNote } from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";

export function ChallengesView() {
  const { chaptersData, roadmap } = usePeerQuest();
  const chapters = chaptersData?.chapters ?? [];
  const generated = roadmap?.generated_chapters ?? [];

  return (
    <div className="stack-gap">
      <header className="journey-head">
        <div>
          <h1 className="journey-title">Challenge Arena · Boss Rooms</h1>
          <p className="muted">
            Pin Alex&apos;s buggy line, prove a failure in the deterministic Python Code Verifier, and resist adversarial excuses.
          </p>
        </div>
        <Link className="primary" href="/quest">
          Open 4-Door Mission Map -&gt;
        </Link>
      </header>

      <div className="challenge-grid">
        {chapters.map((room, index) => (
          <Link key={room.chapter_id} href={`/desk/${room.chapter_id}`} className="panel challenge-card">
            <div className="spread">
              <p className="eyebrow">Boss Room {index + 1}</p>
              <span className="tag-chip">{room.difficulty}</span>
            </div>
            <h3>{room.room_name}</h3>
            <p className="muted">{room.goal}</p>
            <p style={{ marginTop: 10, color: "#c4b5fd", fontWeight: 650 }}>Launch Verifier Desk -&gt;</p>
          </Link>
        ))}

        {generated.map((gen) => (
          <Link key={gen.chapter_id} href={`/desk/${gen.chapter_id}`} className="panel challenge-card">
            <div className="spread">
              <p className="eyebrow">Uploaded Week</p>
              <span className="tag-chip is-green">{gen.parsed_summary.matched_algorithm}</span>
            </div>
            <h3>{gen.storyline.chapter_title}</h3>
            <p className="muted">{gen.storyline.storyline_hook}</p>
            <p style={{ marginTop: 10, color: "#6ee7b7", fontWeight: 650 }}>Launch Generated Boss -&gt;</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function ProgressView() {
  const { learnerId, progress, notes, roadmap, refreshAll } = usePeerQuest();

  const [noteTitle, setNoteTitle] = useState("");
  const [noteTopic, setNoteTopic] = useState("Binary Search");
  const [noteContent, setNoteContent] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  async function handleUploadNote(event: FormEvent) {
    event.preventDefault();
    setNoteError(null);
    if (noteTitle.trim().length < 2 || noteContent.trim().length < 5) {
      setNoteError("Provide a title (min 2 chars) and content (min 5 chars).");
      return;
    }
    setSavingNote(true);
    try {
      await uploadNote({
        learner_id: learnerId,
        title: noteTitle.trim(),
        topic: noteTopic.trim() || null,
        content: noteContent.trim(),
      });
      setNoteTitle("");
      setNoteContent("");
      await refreshAll();
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : "Failed to save note.");
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteNote(noteId: string) {
    try {
      await deleteNote(learnerId, noteId);
      await refreshAll();
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  const masteryEntries = Object.entries(progress?.current_mastery ?? {});

  return (
    <div className="stack-gap">
      <header className="journey-head">
        <div>
          <h1 className="journey-title">Progress &amp; Dreamer Monitor</h1>
          <p className="muted">
            Live DynamoDB mastery deltas, blind spots, Glitch Hound distance, Dreamer history, and S3 lecture notes for{" "}
            <strong>{progress?.learner.display_name ?? learnerId}</strong>.
          </p>
        </div>
        <span className="tag-chip is-green">
          Storage: {progress?.storage_mode ?? "dynamodb"} · S3 Notes: {notes?.storage_backend ?? "s3"}
        </span>
      </header>

      <div className="arena-grid">
        <section className="panel stack-gap">
          <div className="spread">
            <h2>Skill Mastery &amp; Delta</h2>
            <span>
              Vault Escape: <strong>{roadmap?.completion_pct ?? 0}%</strong>
            </span>
          </div>

          {masteryEntries.map(([skill, val]) => {
            const delta = progress?.mastery_delta?.[skill] ?? 0;
            const deltaTag = delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : "0";
            return (
              <div key={skill} className="stack-gap" style={{ gap: 4 }}>
                <div className="progress-row">
                  <span>{skill}</span>
                  <div className="row">
                    <span className={`tag-chip ${delta > 0 ? "is-green" : delta < 0 ? "is-red" : ""}`}>
                      {deltaTag}
                    </span>
                    <strong>{val}%</strong>
                  </div>
                </div>
                <div className="bar">
                  <span style={{ width: `${val}%` }} />
                </div>
              </div>
            );
          })}

          <div className="grid-2" style={{ marginTop: 8 }}>
            <div className="panel" style={{ background: "#110f1f" }}>
              <p className="eyebrow">Active Blind Spots</p>
              {progress?.active_blind_spots.length ? (
                <div className="tag-row" style={{ marginTop: 6 }}>
                  {progress.active_blind_spots.map((spot) => (
                    <span key={spot} className="tag-chip is-red">
                      {spot}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="muted" style={{ marginTop: 6 }}>
                  Zero active blind spots logged.
                </p>
              )}
            </div>
            <div className="panel" style={{ background: "#110f1f" }}>
              <p className="eyebrow">Pushback &amp; Precision Stats</p>
              <p style={{ marginTop: 6, fontSize: "0.85rem" }}>
                Hold Firm: <strong>{progress?.pushback_outcomes?.hold_firm ?? 0}</strong> · Fold:{" "}
                <strong>{progress?.pushback_outcomes?.fold_to_peer ?? 0}</strong> · Guess:{" "}
                <strong>{progress?.pushback_outcomes?.surface_guess ?? 0}</strong>
              </p>
              <p className="muted" style={{ marginTop: 4, fontSize: "0.82rem" }}>
                False pins: {progress?.total_false_positives ?? 0} · Hints used: {progress?.total_hints_used ?? 0}
              </p>
            </div>
          </div>
        </section>

        <section className="panel stack-gap">
          <h2>Dreamer Consolidation History ({progress?.recent_dreams.length ?? 0})</h2>
          {progress?.recent_dreams.length ? (
            progress.recent_dreams.map((item) => (
              <div key={item.dream_id} className="panel" style={{ background: "#110f1f" }}>
                <div className="spread">
                  <strong>{item.blueprint.next_chapter_title}</strong>
                  <span className="tag-chip is-amber">{item.blueprint.outcome_branch}</span>
                </div>
                <p className="muted" style={{ marginTop: 6, fontSize: "0.84rem" }}>
                  {item.blueprint.rationale}
                </p>
                <small className="muted" style={{ display: "block", marginTop: 6 }}>
                  Pruned {item.pruned_log_count} stale logs · Kept {item.retained_log_count} verified signals · {item.ai_source}
                </small>
              </div>
            ))
          ) : (
            <p className="muted">Complete Door 4 or run Dreamer consolidation on any Boss session to record blueprints here.</p>
          )}
        </section>
      </div>

      {/* S3 Lecture Notes Section */}
      <section className="panel stack-gap">
        <div className="spread">
          <h2>S3 Lecture Notes ({notes?.total_notes ?? 0})</h2>
          <span className="tag-chip">{notes?.s3_bucket ?? "team11-peerquest-notes"}</span>
        </div>

        <form className="grid-2" onSubmit={handleUploadNote}>
          <div className="stack-gap" style={{ gap: 8 }}>
            <input
              type="text"
              className="upload-input"
              placeholder="Note title (e.g. Insertion Sort Index-0 Rule)"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
            />
            <input
              type="text"
              className="upload-input"
              placeholder="Topic"
              value={noteTopic}
              onChange={(e) => setNoteTopic(e.target.value)}
            />
            <textarea
              rows={3}
              className="upload-input"
              placeholder="Write or paste summary rule..."
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
            />
            {noteError ? <span className="tag-chip is-red">{noteError}</span> : null}
            <button type="submit" className="primary" disabled={savingNote}>
              {savingNote ? "Saving to S3..." : "Save Note to S3 ->"}
            </button>
          </div>

          <div className="stack-gap" style={{ gap: 8 }}>
            {notes?.notes.length ? (
              notes.notes.map((note) => (
                <div key={note.note_id} className="panel" style={{ background: "#110f1f", padding: 12 }}>
                  <div className="spread">
                    <strong>{note.title}</strong>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => void handleDeleteNote(note.note_id)}
                    >
                      Delete
                    </button>
                  </div>
                  <p className="muted" style={{ marginTop: 4, fontSize: "0.82rem" }}>
                    {note.content.slice(0, 180)}
                    {note.content.length > 180 ? "..." : ""}
                  </p>
                  <small className="muted">
                    {note.storage_backend.toUpperCase()} · {note.s3_key}
                  </small>
                </div>
              ))
            ) : (
              <p className="muted">No lecture notes stored yet. Upload a PDF slide deck or add a quick rule on the left.</p>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}

export function AchievementsView() {
  const { roadmap, progress, notes } = usePeerQuest();
  const completedMissions = new Set(
    roadmap?.weeks.flatMap((w) => w.missions).filter((m) => m.status === "completed").map((m) => m.mission_id) ?? [],
  );

  const items = [
    {
      title: "Gate 1 Pointer Tracer",
      copy: "Predicted every loop pointer step in Python without mistakes.",
      on: completedMissions.has("mission_1_trace"),
    },
    {
      title: "Bridge Architect",
      copy: "Repaired broken code blocks and passed all 3 edge-case unit tests.",
      on: completedMissions.has("mission_2_patch"),
    },
    {
      title: "Concept Mentor",
      copy: "Corrected Alex's misconception and explained the invariant clearly.",
      on: completedMissions.has("mission_3_teach_alex"),
    },
    {
      title: "Glitch Vault Escapee",
      copy: "Pinned Alex's Boss flaw, broke it in Python, held firm, and outran the Glitch Hound (100m).",
      on: Boolean(roadmap?.escaped_vault),
    },
    {
      title: "Anti-Sycophancy Defender",
      copy: "Held firm during adversarial AI pushback at least once.",
      on: (progress?.pushback_outcomes?.hold_firm ?? 0) > 0,
    },
    {
      title: "Course Pack Explorer",
      copy: "Uploaded university PDF/TXT lecture materials to generate custom adventures or S3 notes.",
      on: (roadmap?.generated_chapters.length ?? 0) > 0 || (notes?.total_notes ?? 0) > 0,
    },
  ];

  return (
    <div className="stack-gap">
      <header className="journey-head">
        <div>
          <h1 className="journey-title">Achievements · Glitch Vault Badges</h1>
          <p className="muted">Unlocked directly from persisted AWS DynamoDB and S3 progress.</p>
        </div>
      </header>
      <div className="achieve-grid">
        {items.map((item) => (
          <article key={item.title} className="panel achieve">
            <p className={`status ${item.on ? "completed" : "locked"}`}>{item.on ? "Unlocked" : "Locked"}</p>
            <h3>{item.title}</h3>
            <p className="muted">{item.copy}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
