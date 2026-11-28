import chaptersFile from "@/data/chapters.json";
import glossaryFile from "@/data/glossary.json";
import narrativeFile from "@/data/narrative.json";
import peerFile from "@/data/peer-lines.json";
import type { Chapter, ChaptersFile, LearnerProfile, PeerPack, PushbackAction } from "./types";

const chapters = chaptersFile as ChaptersFile;
const peerLines = peerFile as Record<string, PeerPack>;

export const narrative = narrativeFile;
export const glossary = glossaryFile.terms;
export const courseLabel = chapters.course;

export function allChapters(): Chapter[] {
  return chapters.chapters;
}

export function allLearners(): LearnerProfile[] {
  return chapters.demo_profiles ?? [];
}

export function getChapter(slug: string | null | undefined): Chapter | null {
  if (!slug) return null;
  return (
    chapters.chapters.find(
      (chapter) => chapter.slug === slug || chapter.chapter_id === slug || chapter.aliases.includes(slug),
    ) ?? null
  );
}

export function getLearner(id: string | null | undefined): LearnerProfile | null {
  if (!id) return null;
  return (chapters.demo_profiles ?? []).find((profile) => profile.learner_id === id) ?? null;
}

export function profileCopy(id: string | null | undefined) {
  return narrative.profiles.find((profile) => profile.learner_id === id) ?? null;
}

export function roomCopy(slug: string) {
  return narrative.rooms[slug as keyof typeof narrative.rooms];
}

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ""));
}

export function say(
  slug: string,
  key: keyof Omit<PeerPack, "pushback">,
  plain: boolean,
  vars: Record<string, string | number> = {},
): string {
  const pack = peerLines[slug]?.[key];
  if (!pack) return "";
  return fill(plain ? pack.plain : pack.standard, vars);
}

const optionOrder: Record<string, PushbackAction[]> = {
  binary_search_vault: ["fold_to_peer", "hold_firm", "surface_guess"],
  insertion_sort_gate: ["surface_guess", "hold_firm", "fold_to_peer"],
  pushback_drill: ["fold_to_peer", "surface_guess", "hold_firm"],
};

export function pushbackView(chapter: Chapter, plain: boolean) {
  const extra = peerLines[chapter.slug]?.pushback;
  const order = optionOrder[chapter.slug] ?? chapter.pushback_defense.options.map((option) => option.action);
  return {
    excuse: plain && extra ? extra.excusePlain : chapter.pushback_defense.excuse_quote,
    defense: chapter.pushback_defense.defense_theme,
    options: order.map((action) => {
      const raw = chapter.pushback_defense.options.find((option) => option.action === action);
      const alt = extra?.options[action];
      return {
        action,
        badge: raw?.badge ?? action,
        title: plain && alt ? alt.title : raw?.title ?? action,
        reply: plain && alt ? alt.reply : raw?.sample_reply ?? "",
      };
    }),
  };
}

export function guardrailCopy(plain: boolean): string {
  return plain ? narrative.guardrail.plain : narrative.guardrail.standard;
}

export function debriefCopy(action: PushbackAction, plain: boolean): string {
  const pack = narrative.debrief[action];
  return plain ? pack.plain : pack.standard;
}
