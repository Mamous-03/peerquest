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
  fetchChapters,
  fetchHealth,
  fetchNotes,
  fetchProgress,
  fetchRoadmap,
  generateChapterFromUploads,
  resetLearner,
  type ChaptersResponse,
  type GeneratedChapterRecord,
  type HealthResponse,
  type LearnerId,
  type LearnerProgressResponse,
  type LearnerRoadmapResponse,
  type NotesListResponse,
} from "@/lib/api";

const DEMO_LEARNER_ID: LearnerId = "student_a";

type PeerQuestContextValue = {
  learnerId: LearnerId;
  health: HealthResponse | null;
  chaptersData: ChaptersResponse | null;
  roadmap: LearnerRoadmapResponse | null;
  progress: LearnerProgressResponse | null;
  notes: NotesListResponse | null;
  loading: boolean;
  resetting: boolean;
  backendOnline: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  resetDemo: () => Promise<void>;
  uploadLectureFiles: (formData: FormData) => Promise<GeneratedChapterRecord>;
};

const PeerQuestContext = createContext<PeerQuestContextValue | null>(null);

export function PeerQuestProvider({ children }: { children: ReactNode }) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [chaptersData, setChaptersData] = useState<ChaptersResponse | null>(null);
  const [roadmap, setRoadmap] = useState<LearnerRoadmapResponse | null>(null);
  const [progress, setProgress] = useState<LearnerProgressResponse | null>(null);
  const [notes, setNotes] = useState<NotesListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [backendOnline, setBackendOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [h, ch, rm, prog, n] = await Promise.all([
        fetchHealth(),
        fetchChapters(),
        fetchRoadmap(DEMO_LEARNER_ID),
        fetchProgress(DEMO_LEARNER_ID),
        fetchNotes(DEMO_LEARNER_ID),
      ]);
      setHealth(h);
      setChaptersData(ch);
      setRoadmap(rm);
      setProgress(prog);
      setNotes(n);
      setBackendOnline(true);
      setError(null);
    } catch (err) {
      setBackendOnline(false);
      setError(err instanceof Error ? err.message : "Failed to connect to backend.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const resetDemo = useCallback(async () => {
    setResetting(true);
    setError(null);
    try {
      await resetLearner(DEMO_LEARNER_ID);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setResetting(false);
    }
  }, [refreshAll]);

  const uploadLectureFiles = useCallback(
    async (formData: FormData) => {
      const created = await generateChapterFromUploads(formData);
      await refreshAll();
      return created;
    },
    [refreshAll],
  );

  return (
    <PeerQuestContext.Provider
      value={{
        learnerId: DEMO_LEARNER_ID,
        health,
        chaptersData,
        roadmap,
        progress,
        notes,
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
