"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { activeChapter, courses, getChapter, getCourse, samplePacks, type CourseChapter } from "@/data/learning";
import { greeting, materialAck, novaReply, type NovaMemory } from "@/lib/nova";

const STORAGE_KEY = "peerquest-study-v1";

export type ChatMessage = {
  id: string;
  role: "nova" | "student";
  text: string;
  chips: string[];
};

export type StudyMaterial = {
  id: string;
  courseId: string;
  name: string;
  excerpt: string;
};

type StudyState = {
  courseId: string;
  focusChapterId: string | null;
  chatStarted: boolean;
  messages: ChatMessage[];
  materials: StudyMaterial[];
  memory: NovaMemory;
};

type StudyContextValue = {
  ready: boolean;
  state: StudyState;
  course: ReturnType<typeof getCourse>;
  chapter: CourseChapter;
  courseMaterials: StudyMaterial[];
  setCourse: (courseId: string) => void;
  setFocus: (chapterId: string) => void;
  discussChapter: (chapterId: string) => void;
  startChat: () => void;
  sendMessage: (text: string) => void;
  addMaterial: (material: StudyMaterial) => void;
  addPack: (packId: string) => void;
  removeMaterial: (id: string) => void;
};

const initialState: StudyState = {
  courseId: courses[0].id,
  focusChapterId: null,
  chatStarted: false,
  messages: [],
  materials: [],
  memory: { intent: "idle", reason: null },
};

const StudyContext = createContext<StudyContextValue | null>(null);

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function novaMessage(text: string, chips: string[]): ChatMessage {
  return { id: uid(), role: "nova", text, chips };
}

export function StudyProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StudyState>(initialState);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as StudyState;
        if (saved && typeof saved.courseId === "string" && Array.isArray(saved.messages)) {
          setState({ ...initialState, ...saved, memory: saved.memory ?? initialState.memory });
        }
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [ready, state]);

  const value = useMemo<StudyContextValue>(() => {
    const course = getCourse(state.courseId);
    const chapter = getChapter(course, state.focusChapterId);
    const courseMaterials = state.materials.filter((item) => item.courseId === course.id);
    return {
      ready,
      state,
      course,
      chapter,
      courseMaterials,
      setCourse: (courseId) => setState((current) => ({ ...current, courseId, focusChapterId: null })),
      setFocus: (chapterId) => setState((current) => ({ ...current, focusChapterId: chapterId })),
      discussChapter: (chapterId) =>
        setState((current) => {
          const nextCourse = getCourse(current.courseId);
          const nextChapter = getChapter(nextCourse, chapterId);
          const materials = current.materials.filter((item) => item.courseId === nextCourse.id);
          if (!current.chatStarted || !current.messages.length) {
            const hello = greeting(nextCourse, nextChapter, materials);
            return {
              ...current,
              focusChapterId: chapterId,
              chatStarted: true,
              memory: hello.memory,
              messages: [novaMessage(hello.text, hello.chips)],
            };
          }
          return {
            ...current,
            focusChapterId: chapterId,
            memory: { intent: "idle", reason: null },
            messages: [
              ...current.messages,
              novaMessage(
                `Let's stay on ${nextChapter.title}. ${nextChapter.whyItMatters} What feels off about it?`,
                ["I'm bored with studying", "Quiz me on this chapter", materials.length ? "Let's use my course files" : "Add my course files"],
              ),
            ].slice(-40),
          };
        }),
      startChat: () =>
        setState((current) => {
          if (current.chatStarted && current.messages.length) return current;
          const nextCourse = getCourse(current.courseId);
          const nextChapter = getChapter(nextCourse, current.focusChapterId);
          const materials = current.materials.filter((item) => item.courseId === nextCourse.id);
          const hello = greeting(nextCourse, nextChapter, materials);
          return {
            ...current,
            chatStarted: true,
            memory: hello.memory,
            messages: [novaMessage(hello.text, hello.chips)],
          };
        }),
      sendMessage: (text) =>
        setState((current) => {
          const trimmed = text.trim();
          if (!trimmed) return current;
          const nextCourse = getCourse(current.courseId);
          const nextChapter = getChapter(nextCourse, current.focusChapterId);
          const materials = current.materials.filter((item) => item.courseId === nextCourse.id);
          const reply = novaReply(trimmed, current.memory, nextCourse, nextChapter, materials);
          return {
            ...current,
            chatStarted: true,
            memory: reply.memory,
            messages: [
              ...current.messages,
              { id: uid(), role: "student" as const, text: trimmed, chips: [] },
              novaMessage(reply.text, reply.chips),
            ].slice(-40),
          };
        }),
      addMaterial: (material) =>
        setState((current) => {
          const next = { ...current, materials: [...current.materials, material] };
          if (!current.chatStarted) return next;
          const nextCourse = getCourse(current.courseId);
          const nextChapter = getChapter(nextCourse, current.focusChapterId);
          return {
            ...next,
            memory: { intent: "material", reason: current.memory.reason },
            messages: [
              ...current.messages,
              novaMessage(materialAck(material, nextChapter), ["Quiz me on that paragraph", "I'm bored with studying"]),
            ].slice(-40),
          };
        }),
      addPack: (packId) =>
        setState((current) => {
          const pack = samplePacks.find((item) => item.id === packId);
          if (!pack || current.materials.some((item) => item.id === pack.id)) return current;
          const material = { id: pack.id, courseId: pack.courseId, name: pack.name, excerpt: pack.excerpt };
          const nextCourse = getCourse(current.courseId);
          const nextChapter = getChapter(nextCourse, current.focusChapterId);
          const messages = current.chatStarted
            ? [
                ...current.messages,
                novaMessage(materialAck(material, nextChapter), ["Quiz me on that paragraph", "Unpack a sentence"]),
              ].slice(-40)
            : current.messages;
          return {
            ...current,
            materials: [...current.materials, material],
            memory: current.chatStarted ? { intent: "material", reason: current.memory.reason } : current.memory,
            messages,
          };
        }),
      removeMaterial: (id) =>
        setState((current) => ({ ...current, materials: current.materials.filter((item) => item.id !== id) })),
    };
  }, [ready, state]);

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy() {
  const value = useContext(StudyContext);
  if (!value) throw new Error("useStudy must be used inside StudyProvider");
  return value;
}

export function fallbackExcerpt(fileName: string, chapter: CourseChapter) {
  const name = fileName.toLowerCase();
  if (/binary|search/.test(name)) {
    return "Binary search on a sorted array. The range is inclusive, so the loop is while left <= right. A one-element array is still a real case.";
  }
  if (/sort|insert/.test(name)) {
    return "Insertion sort shifts larger values right. The inner loop has to be allowed to reach index 0 when a new minimum arrives.";
  }
  return `You added ${fileName} while studying ${chapter.title}. This demo keeps the file name and your notes in the browser. Tell me which section to open first.`;
}

export { activeChapter };
