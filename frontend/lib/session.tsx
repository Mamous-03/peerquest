"use client";

import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from "react";
import { getChapter, getLearner } from "./content";
import { initialSession, reducer } from "./engine";
import type { Action, Chapter, LearnerProfile, SessionState } from "./types";

const STORAGE_KEY = "peerquest-demo-v1";

type SessionContextValue = {
  state: SessionState;
  dispatch: Dispatch<Action>;
  ready: boolean;
  learner: LearnerProfile | null;
  chapter: Chapter | null;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialSession);

  useEffect(() => {
    let saved: unknown = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) saved = JSON.parse(raw) as unknown;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    dispatch({ type: "boot", saved });
  }, []);

  useEffect(() => {
    if (!state.booted) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const value: SessionContextValue = {
    state,
    dispatch,
    ready: state.booted,
    learner: getLearner(state.learnerId),
    chapter: getChapter(state.chapterSlug),
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
