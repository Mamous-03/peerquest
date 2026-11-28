"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { sendPeerChat, startSession, type PublicChapter } from "@/lib/api";
import { usePeerQuest } from "@/lib/peerquest";

type LiveChatItem = {
  id: string;
  role: "alex" | "student";
  text: string;
  meta?: string;
};

const QUICK_PROMPTS = [
  "Does your loop still check the last item when left == right?",
  "What happens when the smallest number needs to move to index 0?",
  "What invariant guarantees your search never skips the exact key?",
];

export function PeerChat() {
  const { learnerId, chaptersData, roadmap, backendOnline } = usePeerQuest();

  const availableChapters = useMemo(() => {
    const base = [...(chaptersData?.chapters ?? [])];
    const hasBst = (roadmap?.generated_chapters ?? []).some(
      (g) => g.parsed_summary.matched_algorithm === "bst_locate",
    );
    if (hasBst) {
      base.push({
        chapter_id: "chapter_bst_locate",
        slug: "bst_locate_vault",
        aliases: ["bst_locate"],
        chapter_number: 4,
        title: "Boss Arena: External BST locate(k)",
        room_name: "Search Tree Gate",
        unlock_condition: "Generated from uploaded Suchstrukturen slides",
        difficulty: "Generated Boss",
        algorithm: "bst_locate",
        requires_target: true,
        goal: "Return minimal key >= target in external BST sorted leaves.",
        alex_intro: "My external BST locate(k) looks right to me on normal keys. Challenge my reasoning!",
        mastery_skill_key: "Loop Invariant Discipline",
        code_lines: [],
        concept_tools: [],
        quick_reasons: {},
        presets: [],
        total_hints: 3,
        week_number: 2,
        week_title: "Suchstrukturen",
        mission_number: 4,
      } satisfies PublicChapter);
    }
    return base;
  }, [chaptersData, roadmap]);

  const [selectedChapterId, setSelectedChapterId] = useState<string>("chapter_1_binary_search");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LiveChatItem[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [guardrailNote, setGuardrailNote] = useState(
    "Guardrail active: Alex defends his draft until you prove a counterexample in the Boss Desk.",
  );

  useEffect(() => {
    if (!backendOnline) return;
    let cancelled = false;

    async function initChatSession() {
      setChatError(null);
      try {
        const res = await startSession({ learner_id: learnerId, chapter_id: selectedChapterId });
        if (cancelled) return;
        setSessionId(res.session.session_id);
        setMessages([
          {
            id: "intro",
            role: "alex",
            text: res.alex_message,
            meta: `${res.chapter.title} · Conviction ${res.session.conviction_pct}%`,
          },
        ]);
      } catch (err) {
        if (cancelled) return;
        setChatError(err instanceof Error ? err.message : "Failed to start Alex chat session.");
      }
    }

    void initChatSession();
    return () => {
      cancelled = true;
    };
  }, [learnerId, selectedChapterId, backendOnline]);

  async function handleSend(text: string) {
    const clean = text.trim();
    if (clean.length < 2 || !sessionId || sending) return;
    setDraft("");
    setSending(true);
    setChatError(null);
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "student", text: clean }]);
    try {
      const res = await sendPeerChat({ session_id: sessionId, student_message: clean, demo_mode: false });
      setGuardrailNote(res.peer_response.guardrail_note);
      setMessages((prev) => [
        ...prev,
        {
          id: res.step_log.log_id,
          role: "alex",
          text: res.peer_response.message,
          meta: `${res.ai_source} · ${res.model_id} · stance: ${res.peer_response.stance}`,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void handleSend(draft);
  }

  return (
    <div className="peer-shell">
      <aside className="panel peer-side">
        <p className="eyebrow">Live AI Study Partner · Guardrails Active</p>
        <h2>Alex Workspace</h2>
        <p className="muted">
          Discuss algorithm invariants directly with Amazon Nova Lite. Alex will not give away answers or concede without Python proof.
        </p>

        <div className="upload-field">
          <label htmlFor="chat-chapter">Topic Context</label>
          <select
            id="chat-chapter"
            className="boss-select"
            value={selectedChapterId}
            onChange={(e) => setSelectedChapterId(e.target.value)}
          >
            {availableChapters.map((ch) => (
              <option key={ch.chapter_id} value={ch.chapter_id}>
                {ch.title}
              </option>
            ))}
          </select>
        </div>

        <div className="panel" style={{ background: "#110f1f" }}>
          <p className="eyebrow">Code Guardrail</p>
          <p style={{ marginTop: 4, fontSize: "0.84rem" }}>{guardrailNote}</p>
        </div>

        <Link className="primary wide" href={`/desk/${selectedChapterId}`}>
          Open Code Verifier Desk -&gt;
        </Link>
        <Link className="ghost wide" href="/quest" style={{ display: "grid", placeItems: "center" }}>
          Back to 4-Door Missions
        </Link>
      </aside>

      <section className="panel peer-main">
        <div className="spread" style={{ marginBottom: 12 }}>
          <div>
            <h2>Chat with Alex</h2>
            <small className="muted">Session: {sessionId ?? "Connecting..."}</small>
          </div>
          <span className="tag-chip is-green">Live Bedrock / OpenRouter</span>
        </div>

        {chatError ? <p className="tag-chip is-red">{chatError}</p> : null}

        <div className="thread">
          {messages.map((item) => (
            <article key={item.id} className={`bubble ${item.role === "student" ? "student" : "nova"}`}>
              <p>{item.text}</p>
              {item.meta ? (
                <small style={{ display: "block", marginTop: 6, opacity: 0.72, fontSize: "0.72rem" }}>
                  {item.meta}
                </small>
              ) : null}
            </article>
          ))}
        </div>

        <div className="chips">
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              className="chip-btn"
              disabled={!sessionId || sending}
              onClick={() => void handleSend(chip)}
            >
              {chip}
            </button>
          ))}
        </div>

        <form className="composer" onSubmit={onSubmit}>
          <textarea
            rows={1}
            value={draft}
            placeholder="Question Alex about a loop condition, edge case, or invariant..."
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend(draft);
              }
            }}
          />
          <button type="submit" className="primary composer-send" disabled={!sessionId || sending}>
            {sending ? "..." : "Send"}
          </button>
        </form>
      </section>
    </div>
  );
}
