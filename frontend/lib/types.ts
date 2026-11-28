export type PushbackAction = "hold_firm" | "fold_to_peer" | "surface_guess";

export type Tone = "neutral" | "info" | "warn" | "danger" | "success";

export type Signal = {
  status: string;
  tone: Tone;
  note: string;
};

export type Hint = {
  step: number;
  kind: string;
  title: string;
  text: string;
};

export type Preset = {
  label: string;
  array: number[];
  target: number | null;
  expected_to_break: boolean;
};

export type PushOption = {
  action: PushbackAction;
  badge: string;
  title: string;
  sample_reply: string;
};

export type Chapter = {
  chapter_id: string;
  slug: string;
  aliases: string[];
  chapter_number: number;
  title: string;
  room_name: string;
  unlock_condition: string;
  difficulty: string;
  algorithm: "binary_search" | "insertion_sort" | "binary_search_first_occurrence";
  requires_target: boolean;
  goal: string;
  alex_intro: string;
  mastery_skill_key: string;
  code_lines: string[];
  bug_line: number;
  fixed_line_text: string;
  bug_concept_tool: string;
  concept_tools: string[];
  diagnosis_keywords: string[];
  quick_reasons: { strong: string; vague: string };
  hint_ladder: Hint[];
  presets: Preset[];
  pushback_defense: {
    excuse_quote: string;
    defense_theme: string;
    options: PushOption[];
  };
};

export type SeedLog = {
  log_id: string;
  session_ref: string;
  text: string;
  is_stale: boolean;
  reason_stale: string | null;
};

export type LearnerProfile = {
  learner_id: string;
  display_name: string;
  role_label: string;
  description: string;
  recommended_path: string;
  initial_mastery: Record<string, number>;
  seeded_noisy_logs: SeedLog[];
};

export type ChaptersFile = {
  schema_version: string;
  course: string;
  demo_profiles: LearnerProfile[];
  chapters: Chapter[];
};

export type Localized = { standard: string; plain: string };

export type PeerPack = {
  intro: Localized;
  needReason: Localized;
  falsePin: Localized;
  pinOk: Localized;
  verifyPass: Localized;
  verifyFail: Localized;
  hold: Localized;
  fold: Localized;
  surface: Localized;
  badInput: Localized;
  pushback: {
    excusePlain: string;
    options: Record<PushbackAction, { title: string; reply: string }>;
  };
};

export type VerifierSnapshot = {
  valid: boolean;
  error: string | null;
  actualText: string;
  expectedText: string;
  passed: boolean;
  bugConfirmed: boolean;
  trace: string[];
  inputLabel: string;
  steps: number;
};

export type AuditEntry = { id: string; text: string };

export type BlindSpot = {
  code: string;
  label: string;
  severity: "high" | "medium" | "resolved";
  evidence: string;
};

export type DreamOutcome =
  | "path_a_mastery"
  | "path_b_sycophancy"
  | "path_b_surface"
  | "incomplete";

export type DreamState = {
  status: "idle" | "running" | "done";
  stageIndex: number;
  outcome: DreamOutcome | null;
  unlockedSlug: string | null;
  summary: string;
};

export type Reflection = {
  belief: string;
  proof: string;
  almostFolded: string;
  mondayLine: string;
  enjoyment: number;
  submitted: boolean;
};

export type Signals = {
  detection: Signal;
  diagnosis: Signal;
  verifier: Signal;
  pushback: Signal;
};

export type SettledNight = {
  action: PushbackAction;
  slug: string;
  line: string;
  proof: string;
};

export type SessionState = {
  learnerId: string | null;
  chapterSlug: string;
  plainLanguage: boolean;
  stepStage: 1 | 2 | 3 | 4 | 5;
  hintsRevealed: number;
  pinnedLine: number | null;
  selectedConcept: string;
  reason: string;
  pinVerified: boolean;
  falsePositives: number;
  diagnosisQuality: "pending" | "sharp" | "vague";
  arrayText: string;
  targetText: string;
  lastVerifier: VerifierSnapshot | null;
  breakingCase: VerifierSnapshot | null;
  counterexampleBroken: boolean;
  pushbackAction: PushbackAction | null;
  settled: SettledNight | null;
  codeFixed: boolean;
  conviction: number;
  peerMessage: string;
  peerStance: "confident" | "skeptical" | "defensive" | "convinced" | "stubborn";
  signals: Signals;
  mastery: Record<string, number>;
  blindSpots: BlindSpot[];
  auditLog: AuditEntry[];
  dream: DreamState;
  unlockedSlugs: string[];
  reflection: Reflection;
  roomsCleared: string[];
  seq: number;
  booted: boolean;
};

export type Action =
  | { type: "hydrate"; saved: unknown }
  | { type: "boot"; saved: unknown }
  | { type: "chooseLearner"; learnerId: string }
  | { type: "togglePlain" }
  | { type: "openChapter"; slug: string }
  | { type: "pinLine"; line: number }
  | { type: "setConcept"; concept: string }
  | { type: "setReason"; reason: string }
  | { type: "fillReason"; kind: "strong" | "vague" }
  | { type: "submitPin" }
  | { type: "setArray"; value: string }
  | { type: "setTarget"; value: string }
  | { type: "applyPreset"; index: number }
  | { type: "runVerifier" }
  | { type: "choosePushback"; action: PushbackAction }
  | { type: "revealHint" }
  | { type: "dreamStart" }
  | { type: "dreamTick" }
  | { type: "dreamFinishNow" }
  | { type: "setReflection"; field: "belief" | "proof" | "almostFolded" | "mondayLine"; value: string }
  | { type: "setEnjoyment"; value: number }
  | { type: "submitReflection" }
  | { type: "draftReflection" }
  | { type: "replayRoom" }
  | { type: "resetAll" };
