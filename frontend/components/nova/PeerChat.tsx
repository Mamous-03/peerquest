"use client";

import { useState } from "react";
import { useStudy } from "@/lib/study";
import { Icon } from "./Icons";

export function PeerChat() {
  const { course, chapter, state, startChat, sendMessage } = useStudy();
  const [draft, setDraft] = useState("");
  const last = state.messages[state.messages.length - 1];

  function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    sendMessage(trimmed);
    setDraft("");
  }

  return (
    <div className="peer-screen">
      <header className="peer-intro">
        <h1>Learn with Alex</h1>
        <p>Ask questions, explore difficult concepts, and get hints tailored to your learning journey.</p>
      </header>
      <section className="chat-shell" aria-label="Conversation with Alex">
        {!state.chatStarted ? (
          <div className="chat-empty">
            <span className="spark">
              <Icon name="peer" size={28} />
            </span>
            <h2>Alex is ready when you are</h2>
            <p className="muted">Start a conversation about {chapter.title} in {course.title}.</p>
            <button type="button" className="primary" onClick={startChat}>
              Start chatting
            </button>
          </div>
        ) : (
          <>
            <div className="thread">
              {state.messages.map((message) => (
                <article key={message.id} className={`bubble ${message.role}`}>
                  <p>{message.text}</p>
                </article>
              ))}
            </div>
            {last?.role === "nova" && last.chips.length ? (
              <div className="chips" aria-label="Suggested replies">
                {last.chips.map((chip) => (
                  <button key={chip} type="button" className="chip-btn" onClick={() => submit(chip)}>
                    {chip}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
        <form
          className="composer"
          onSubmit={(event) => {
            event.preventDefault();
            submit(draft);
          }}
        >
          <label className="skip" htmlFor="nova-draft" style={{ position: "absolute", left: -9999 }}>
            Message Alex
          </label>
          <textarea
            id="nova-draft"
            rows={1}
            value={draft}
            placeholder={`Talk about ${chapter.title}…`}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit(draft);
              }
            }}
          />
          <span className="course-code composer-course" title={course.title}>
            {course.code.slice(0, 2)}
          </span>
          <button type="submit" className="primary composer-send">
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
