"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  fetchAgentTraces,
  fetchHealth,
  fetchNotes,
  fetchProgress,
  fetchWeeks,
  generateChapterFromUploads,
  resetLearner,
  type AgentTracesResponse,
  type GeneratedChapterRecord,
  type HealthResponse,
  type LearnerId,
  type LearnerProgressResponse,
  type NotesListResponse,
  type WeeksOverviewResponse,
} from "@/lib/api";

const LEARNER_STORAGE_KEY = "peerquest-active-learner";

type PeerQuestContextValue = {
  learnerId: LearnerId;
  setLearnerId: (id: LearnerId) => void;
  health: HealthResponse | null;
  weeksData: WeeksOverviewResponse | null;
  progress: LearnerProgressResponse | null;
  notes: NotesListResponse | null;
  traces: AgentTracesResponse | null;
  loading: boolean;
  resetting: boolean;
  backendOnline: boolean;
  error: string | null;
  refreshAll: (targetLearner?: LearnerId) => Promise<void>;
  resetDemo: () => Promise<void>;
  uploadLectureFiles: (formData: FormData) => Promise<GeneratedChapterRecord>;
};

const PeerQuestContext = createContext<PeerQuestContextValue | null>(null);

export function PeerQuestProvider({ children }: { children: ReactNode }) {
  const [learnerId, setLearnerIdState] = useState<LearnerId>("student_a");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [weeksData, setWeeksData] = useState<WeeksOverviewResponse | null>(null);
  const [progress, setProgress] = useState<LearnerProgressResponse | null>(null);
  const [notes, setNotes] = useState<NotesListResponse | null>(null);
  const [traces, setTraces] = useState<AgentTracesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [backendOnline, setBackendOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(LEARNER_STORAGE_KEY);
      if (saved === "student_a" || saved === "student_b") {
        setLearnerIdState(saved);
      }
    } catch {
      // Ignore unavailable browser storage.
    }
  }, []);

  const refreshAll = useCallback(
    async (targetLearner?: LearnerId) => {
      const activeId = targetLearner ?? learnerId;
      setLoading(true);
      try {
        const [h, wks, prog, n, tr] = await Promise.all([
          fetchHealth(),
          fetchWeeks(activeId),
          fetchProgress(activeId),
          fetchNotes(activeId),
          fetchAgentTraces(activeId),
        ]);
        setHealth(h);
        setWeeksData(wks);
        setProgress(prog);
        setNotes(n);
        setTraces(tr);
        setBackendOnline(true);
        setError(null);
      } catch (err) {
        setBackendOnline(false);
        setError(err instanceof Error ? err.message : "Failed to connect to backend.");
      } finally {
        setLoading(false);
      }
    },
    [learnerId],
  );

  useEffect(() => {
    void refreshAll(learnerId);
  }, [learnerId, refreshAll]);

  const setLearnerId = useCallback((id: LearnerId) => {
    setLearnerIdState(id);
    try {
      sessionStorage.setItem(LEARNER_STORAGE_KEY, id);
    } catch {
      // Ignore unavailable browser storage.
    }
  }, []);

  const resetDemo = useCallback(async () => {
    setResetting(true);
    setError(null);
    try {
      await resetLearner(learnerId);
      await refreshAll(learnerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setResetting(false);
    }
  }, [learnerId, refreshAll]);

  const uploadLectureFiles = useCallback(
    async (formData: FormData) => {
      const created = await generateChapterFromUploads(formData);
      await refreshAll(learnerId);
      return created;
    },
    [learnerId, refreshAll],
  );

  return (
    <PeerQuestContext.Provider
      value={{
        learnerId,
        setLearnerId,
        health,
        weeksData,
        progress,
        notes,
        traces,
        loading,
        resetting,
        backendOnline,
        error,
        refreshAll,
        resetDemo,
        uploadLectureFiles,
      }}
    >
      {children}
    </PeerQuestContext.Provider>
  );
}

export function usePeerQuest() {
  const ctx = useContext(PeerQuestContext);
  if (!ctx) throw new Error("usePeerQuest must be used inside PeerQuestProvider");
  return ctx;
}
