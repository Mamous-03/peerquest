import { computeDream } from "./dream";
import { getChapter, getLearner, profileCopy, say } from "./content";
import type {
  Action,
  BlindSpot,
  Chapter,
  DreamState,
  Reflection,
  PushbackAction,
  SessionState,
  SettledNight,
  Signal,
  Signals,
} from "./types";
import { parseIntegerList, parseTarget, verifyCounterexample } from "./verifier";

const ENTRY = "binary_search_vault";

function pending(note: string): Signal {
  return { status: "Waiting", tone: "neutral", note };
}

function freshSignals(): Signals {
  return {
    detection: pending("Mark the line you do not trust."),
    diagnosis: pending("Name the idea behind the bug."),
    verifier: pending("Break the draft with one input."),
    pushback: pending("Answer when Alex argues back."),
  };
}

function idleDream(): DreamState {
  return { status: "idle", stageIndex: -1, outcome: null, unlockedSlug: null, summary: "", };
}

function blankReflection(): Reflection {
  return { belief: "", proof: "", almostFolded: "", mondayLine: "", enjoyment: 3, submitted: false };
}

function clamp(value: number): number {
  return Math.max(8, Math.min(96, value));
}

function bump(mastery: Record<string, number>, key: string, delta: number): Record<string, number> {
  return { ...mastery, [key]: clamp((mastery[key] ?? 40) + delta) };
}

function bumpMany(mastery: Record<string, number>, pairs: Array<[string, number]>): Record<string, number> {
  let next = { ...mastery };
  const seen = new Set<string>();
  pairs.forEach(([key, delta]) => {
    if (seen.has(key)) return;
    seen.add(key);
    next = bump(next, key, delta);
  });
  return next;
}

function addSpot(spots: BlindSpot[], spot: BlindSpot): BlindSpot[] {
  if (spots.some((item) => item.code === spot.code && item.severity === spot.severity)) return spots;
  return [spot, ...spots].slice(0, 8);
}

function roomInputs(chapter: Chapter): { arrayText: string; targetText: string } {
  const preset = chapter.presets[0];
  return {
    arrayText: preset ? preset.array.join(", ") : "",
    targetText: preset?.target === null || preset?.target === undefined ? "" : String(preset.target),
  };
}

function withLog(state: SessionState, text: string, patch: Partial<SessionState>): SessionState {
  const seq = state.seq + 1;
  return {
    ...state,
    ...patch,
    seq,
    auditLog: [{ id: `e${seq}`, text }, ...state.auditLog].slice(0, 30),
  };
}

export function initialSession(): SessionState {
  const chapter = getChapter(ENTRY);
  const inputs = chapter ? roomInputs(chapter) : { arrayText: "", targetText: "" };
  return {
    learnerId: null,
    chapterSlug: ENTRY,
    plainLanguage: false,
    stepStage: 1,
    hintsRevealed: 0,
    pinnedLine: null,
    selectedConcept: chapter?.concept_tools[0] ?? "Boundary / Termination",
    reason: "",
    pinVerified: false,
    falsePositives: 0,
    diagnosisQuality: "pending",
    arrayText: inputs.arrayText,
    targetText: inputs.targetText,
    lastVerifier: null,
    breakingCase: null,
    counterexampleBroken: false,
    pushbackAction: null,
    settled: null,
    codeFixed: false,
    conviction: 90,
    peerMessage: chapter?.alex_intro ?? "",
    peerStance: "confident",
    signals: freshSignals(),
    mastery: {},
    blindSpots: [],
    auditLog: [],
    dream: idleDream(),
    unlockedSlugs: [ENTRY],
    reflection: blankReflection(),
    roomsCleared: [],
    seq: 0,
    booted: false,
  };
}

function enterRoom(state: SessionState, slug: string, audit: string): SessionState {
  const chapter = getChapter(slug);
  if (!chapter) return state;
  const inputs = roomInputs(chapter);
  return withLog(state, audit, {
    chapterSlug: chapter.slug,
    stepStage: 1,
    hintsRevealed: 0,
    pinnedLine: null,
    selectedConcept: chapter.concept_tools[0] ?? "Boundary / Termination",
    reason: "",
    pinVerified: false,
    falsePositives: 0,
    diagnosisQuality: "pending",
    arrayText: inputs.arrayText,
    targetText: inputs.targetText,
    lastVerifier: null,
    breakingCase: null,
    counterexampleBroken: false,
    pushbackAction: null,
    codeFixed: false,
    conviction: 90,
    peerMessage: say(chapter.slug, "intro", state.plainLanguage) || chapter.alex_intro,
    peerStance: "confident",
    signals: freshSignals(),
  });
}

export function isUnlocked(state: SessionState, slug: string): boolean {
  return slug === ENTRY || state.unlockedSlugs.includes(slug);
}

function finishDream(state: SessionState): SessionState {
  const result = computeDream(state);
  const unlocked =
    result.slug && !state.unlockedSlugs.includes(result.slug)
      ? [...state.unlockedSlugs, result.slug]
      : state.unlockedSlugs;
  return withLog(state, result.audit, {
    unlockedSlugs: unlocked,
    dream: {
      status: "done",
      stageIndex: 4,
      outcome: result.outcome,
      unlockedSlug: result.slug,
      summary: result.summary,
    },
  });
}

function proofSentence(state: SessionState, chapter: Chapter): string {
  const source = state.breakingCase?.bugConfirmed
    ? state.breakingCase
    : state.lastVerifier?.bugConfirmed
      ? state.lastVerifier
      : null;
  if (source && source.actualText !== source.expectedText) {
    return `${source.inputLabel} made the draft return ${source.actualText}. A correct run returns ${source.expectedText}.`;
  }
  const preset = chapter.presets.find((item) => item.expected_to_break);
  if (preset) {
    const result = verifyCounterexample(chapter.algorithm, preset.array, preset.target, false);
    if (result.valid && result.bugConfirmed && result.actualText !== result.expectedText) {
      return `${result.inputLabel} made the draft return ${result.actualText}. A correct run returns ${result.expectedText}.`;
    }
  }
  return "A concrete input, not a feeling, is what moved Alex.";
}

function rememberNight(state: SessionState, chapter: Chapter, action: PushbackAction): SettledNight {
  const line = chapter.code_lines[chapter.bug_line - 1]?.trim() ?? "the pinned line";
  return { action, slug: chapter.slug, line, proof: proofSentence(state, chapter) };
}

function isPushback(value: unknown): value is PushbackAction {
  return value === "hold_firm" || value === "fold_to_peer" || value === "surface_guess";
}

function settledFromSaved(raw: Record<string, unknown>, spots: BlindSpot[], dream: Record<string, unknown> | null): SettledNight | null {
  const record = asRecord(raw.settled);
  if (record && isPushback(record.action) && typeof record.slug === "string" && getChapter(record.slug)) {
    return {
      action: record.action,
      slug: record.slug,
      line: typeof record.line === "string" ? record.line : "",
      proof: typeof record.proof === "string" ? record.proof : "",
    };
  }
  for (const spot of [...spots].reverse()) {
    const match = /^(fold|surface|mastery)-(.+)$/.exec(spot.code);
    if (!match || !getChapter(match[2])) continue;
    const chapter = getChapter(match[2])!;
    const action: PushbackAction = match[1] === "fold" ? "fold_to_peer" : match[1] === "surface" ? "surface_guess" : "hold_firm";
    return {
      action,
      slug: chapter.slug,
      line: chapter.code_lines[chapter.bug_line - 1]?.trim() ?? "",
      proof: "A concrete input, not a feeling, is what moved Alex.",
    };
  }
  const outcome = dream?.outcome;
  if (outcome !== "path_a_mastery" && outcome !== "path_b_sycophancy" && outcome !== "path_b_surface") return null;
  const chapter = getChapter(ENTRY)!;
  return {
    action: outcome === "path_a_mastery" ? "hold_firm" : outcome === "path_b_surface" ? "surface_guess" : "fold_to_peer",
    slug: chapter.slug,
    line: chapter.code_lines[chapter.bug_line - 1]?.trim() ?? "",
    proof: "A concrete input, not a feeling, is what moved Alex.",
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function sanitize(saved: unknown): SessionState {
  const base = initialSession();
  const raw = asRecord(saved);
  if (!raw) return base;
  const learnerId = typeof raw.learnerId === "string" && getLearner(raw.learnerId) ? raw.learnerId : null;
  const chapterSlug = typeof raw.chapterSlug === "string" && getChapter(raw.chapterSlug) ? raw.chapterSlug : ENTRY;
  const reflection = asRecord(raw.reflection);
  const dream = asRecord(raw.dream);
  const signals = asRecord(raw.signals);
  return {
    ...base,
    learnerId,
    chapterSlug,
    plainLanguage: raw.plainLanguage === true,
    stepStage: ([1, 2, 3, 4, 5].includes(Number(raw.stepStage)) ? Number(raw.stepStage) : 1) as SessionState["stepStage"],
    hintsRevealed: Number(raw.hintsRevealed) || 0,
    pinnedLine: typeof raw.pinnedLine === "number" ? raw.pinnedLine : null,
    selectedConcept: typeof raw.selectedConcept === "string" ? raw.selectedConcept : base.selectedConcept,
    reason: typeof raw.reason === "string" ? raw.reason : "",
    pinVerified: raw.pinVerified === true,
    falsePositives: Number(raw.falsePositives) || 0,
    diagnosisQuality: raw.diagnosisQuality === "sharp" || raw.diagnosisQuality === "vague" ? raw.diagnosisQuality : "pending",
    arrayText: typeof raw.arrayText === "string" ? raw.arrayText : base.arrayText,
    targetText: typeof raw.targetText === "string" ? raw.targetText : base.targetText,
    lastVerifier: (raw.lastVerifier as SessionState["lastVerifier"]) ?? null,
    breakingCase:
      raw.breakingCase && typeof raw.breakingCase === "object"
        ? (raw.breakingCase as SessionState["breakingCase"])
        : null,
    counterexampleBroken: raw.counterexampleBroken === true,
    pushbackAction:
      raw.pushbackAction === "hold_firm" || raw.pushbackAction === "fold_to_peer" || raw.pushbackAction === "surface_guess"
        ? raw.pushbackAction
        : null,
    settled: settledFromSaved(raw, Array.isArray(raw.blindSpots) ? (raw.blindSpots as BlindSpot[]) : [], dream),
    codeFixed: raw.codeFixed === true,
    conviction: typeof raw.conviction === "number" ? raw.conviction : 90,
    peerMessage: typeof raw.peerMessage === "string" ? raw.peerMessage : base.peerMessage,
    peerStance:
      raw.peerStance === "skeptical" ||
      raw.peerStance === "defensive" ||
      raw.peerStance === "convinced" ||
      raw.peerStance === "stubborn"
        ? raw.peerStance
        : "confident",
    signals: {
      detection: (signals?.detection as Signal) ?? base.signals.detection,
      diagnosis: (signals?.diagnosis as Signal) ?? base.signals.diagnosis,
      verifier: (signals?.verifier as Signal) ?? base.signals.verifier,
      pushback: (signals?.pushback as Signal) ?? base.signals.pushback,
    },
    mastery: (raw.mastery as Record<string, number>) ?? (learnerId ? { ...getLearner(learnerId)!.initial_mastery } : {}),
    blindSpots: Array.isArray(raw.blindSpots) ? (raw.blindSpots as BlindSpot[]) : [],
    auditLog: Array.isArray(raw.auditLog) ? (raw.auditLog as SessionState["auditLog"]) : [],
    dream: dream
      ? {
          status: dream.status === "running" || dream.status === "done" ? dream.status : "idle",
          stageIndex: Number(dream.stageIndex ?? -1),
          outcome: (dream.outcome as DreamState["outcome"]) ?? null,
          unlockedSlug: typeof dream.unlockedSlug === "string" ? dream.unlockedSlug : null,
          summary: typeof dream.summary === "string" ? dream.summary : "",
        }
      : idleDream(),
    unlockedSlugs: Array.isArray(raw.unlockedSlugs) ? (raw.unlockedSlugs as string[]) : [ENTRY],
    reflection: {
      belief: typeof reflection?.belief === "string" ? reflection.belief : "",
      proof: typeof reflection?.proof === "string" ? reflection.proof : "",
      almostFolded: typeof reflection?.almostFolded === "string" ? reflection.almostFolded : "",
      mondayLine: typeof reflection?.mondayLine === "string" ? reflection.mondayLine : "",
      enjoyment: typeof reflection?.enjoyment === "number" ? reflection.enjoyment : 3,
      submitted: reflection?.submitted === true,
    },
    roomsCleared: Array.isArray(raw.roomsCleared) ? (raw.roomsCleared as string[]) : [],
    seq: Number(raw.seq) || 0,
    booted: true,
  };
}

function applyPlain(state: SessionState, plain: boolean): SessionState {
  const chapter = getChapter(state.chapterSlug);
  if (!chapter) return { ...state, plainLanguage: plain };
  if (state.stepStage === 1 && !state.pinnedLine && !state.pinVerified && !state.pushbackAction) {
    return {
      ...state,
      plainLanguage: plain,
      peerMessage: say(chapter.slug, "intro", plain) || chapter.alex_intro,
    };
  }
  return { ...state, plainLanguage: plain };
}

export function confidenceScore(state: SessionState): { before: number; after: number; label: string } {
  const action = state.pushbackAction ?? state.settled?.action ?? null;
  const defended = state.roomsCleared.length;
  let after = 2;
  if (action === "fold_to_peer") after = defended > 0 ? 5 : 4;
  else if (action === "surface_guess") after = defended > 0 ? 6 : 5;
  else if (action === "hold_firm") after = defended >= 2 ? 8 : 7;
  else if (defended >= 2) after = 8;
  else if (defended === 1) after = 7;
  else if (state.counterexampleBroken) after = 4;
  const label =
    after >= 7
      ? "Ready to attempt Monday's question"
      : after >= 5
        ? "You can start, if you say why"
        : after >= 4
          ? "You found the bug. The reason still needs a defense."
          : "Still the night you opened the slides";
  return { before: 2, after, label };
}

export function reducer(state: SessionState, action: Action): SessionState {
  switch (action.type) {
    case "hydrate":
      return sanitize(action.saved);
    case "boot":
      return action.saved ? sanitize(action.saved) : { ...state, booted: true };
    case "resetAll":
      return { ...initialSession(), booted: true };
    case "togglePlain":
      return applyPlain(state, !state.plainLanguage);
    case "chooseLearner": {
      if (state.learnerId === action.learnerId) return state;
      const learner = getLearner(action.learnerId);
      if (!learner) return state;
      const next = { ...initialSession(), booted: true };
      const chapter = getChapter(ENTRY)!;
      const short = profileCopy(learner.learner_id)?.short ?? "Student";
      return withLog(
        { ...next, plainLanguage: state.plainLanguage, mastery: { ...learner.initial_mastery }, learnerId: learner.learner_id },
        `Night session started for ${short}.`,
        {
          peerMessage: say(chapter.slug, "intro", state.plainLanguage) || chapter.alex_intro,
        },
      );
    }
    case "openChapter": {
      if (!isUnlocked(state, action.slug)) return state;
      if (state.chapterSlug === action.slug) return state;
      const chapter = getChapter(action.slug);
      return enterRoom(state, action.slug, `Entered ${chapter?.room_name ?? "a room"}.`);
    }
    case "replayRoom": {
      const next = enterRoom(state, state.chapterSlug, "Replayed the current room.");
      return { ...next, dream: idleDream() };
    }
    case "pinLine": {
      if (state.pinVerified || state.codeFixed) return state;
      return {
        ...state,
        pinnedLine: action.line,
        stepStage: state.stepStage < 2 ? 2 : state.stepStage,
      };
    }
    case "setConcept":
      if (state.pinVerified) return state;
      return { ...state, selectedConcept: action.concept };
    case "setReason":
      if (state.pinVerified) return state;
      return { ...state, reason: action.reason };
    case "fillReason": {
      if (state.pinVerified) return state;
      const chapter = getChapter(state.chapterSlug);
      if (!chapter) return state;
      if (action.kind === "strong") {
        return { ...state, selectedConcept: chapter.bug_concept_tool, reason: chapter.quick_reasons.strong };
      }
      const vagueConcept = chapter.concept_tools.find((tool) => tool !== chapter.bug_concept_tool) ?? chapter.concept_tools[0];
      return { ...state, selectedConcept: vagueConcept, reason: chapter.quick_reasons.vague };
    }
    case "submitPin": {
      const chapter = getChapter(state.chapterSlug);
      if (!chapter || state.pinnedLine === null || state.codeFixed) return state;
      const reason = state.reason.trim();
      if (!reason) {
        return {
          ...state,
          peerMessage: say(chapter.slug, "needReason", state.plainLanguage),
          peerStance: "confident",
        };
      }
      if (state.pinnedLine !== chapter.bug_line) {
        const falsePositives = state.falsePositives + 1;
        return withLog(state, `Pinned line ${state.pinnedLine}, which is not the flaw.`, {
          falsePositives,
          conviction: 90,
          peerStance: "confident",
          peerMessage: say(chapter.slug, "falsePin", state.plainLanguage, { line: state.pinnedLine }),
          signals: {
            ...state.signals,
            detection: {
              status: `Miss ×${falsePositives}`,
              tone: "danger",
              note: `Line ${state.pinnedLine} is not the flawed line.`,
            },
          },
        });
      }
      const lowered = reason.toLowerCase();
      const keyword = chapter.diagnosis_keywords.some((item) => lowered.includes(item.toLowerCase()));
      const conceptOk = state.selectedConcept === chapter.bug_concept_tool;
      const sharp = conceptOk && (keyword || reason.length >= 80);
      const spots =
        state.falsePositives > 0
          ? addSpot(state.blindSpots, {
              code: `wander-${chapter.slug}`,
              label: "Pinned another line first",
              severity: "medium",
              evidence: `${state.falsePositives} line(s) before the real flaw in ${chapter.room_name}.`,
            })
          : state.blindSpots;
      return withLog(state, `Pinned line ${chapter.bug_line}. Diagnosis is ${sharp ? "sharp" : "vague"}.`, {
        pinVerified: true,
        stepStage: state.stepStage < 3 ? 3 : state.stepStage,
        conviction: 80,
        diagnosisQuality: sharp ? "sharp" : "vague",
        peerStance: "skeptical",
        peerMessage: say(chapter.slug, "pinOk", state.plainLanguage, { line: chapter.bug_line }),
        blindSpots: spots,
        signals: {
          ...state.signals,
          detection: { status: "Found", tone: "success", note: `Line ${chapter.bug_line} is the flawed line.` },
          diagnosis: sharp
            ? { status: "Sharp", tone: "success", note: state.selectedConcept }
            : { status: "Thin", tone: "warn", note: "The line is right. The reason is still thin." },
        },
      });
    }
    case "setArray":
      return { ...state, arrayText: action.value };
    case "setTarget":
      return { ...state, targetText: action.value };
    case "applyPreset": {
      const chapter = getChapter(state.chapterSlug);
      const preset = chapter?.presets[action.index];
      if (!preset) return state;
      return {
        ...state,
        arrayText: preset.array.join(", "),
        targetText: preset.target === null || preset.target === undefined ? "" : String(preset.target),
      };
    }
    case "runVerifier": {
      const chapter = getChapter(state.chapterSlug);
      if (!chapter || !state.pinVerified) return state;
      const parsed = parseIntegerList(state.arrayText);
      if (!parsed.ok) {
        const snap = verifyCounterexample(chapter.algorithm, [], null, false);
        return {
          ...state,
          lastVerifier: { ...snap, error: parsed.error, inputLabel: state.arrayText || "empty" },
          peerMessage: say(chapter.slug, "badInput", state.plainLanguage),
        };
      }
      let target: number | null = null;
      if (chapter.requires_target) {
        const parsedTarget = parseTarget(state.targetText);
        if (!parsedTarget.ok) {
          return {
            ...state,
            lastVerifier: {
              valid: false,
              error: parsedTarget.error,
              actualText: "—",
              expectedText: "—",
              passed: false,
              bugConfirmed: false,
              trace: [parsedTarget.error],
              inputLabel: state.arrayText,
              steps: 0,
            },
            peerMessage: say(chapter.slug, "badInput", state.plainLanguage),
          };
        }
        target = parsedTarget.value;
      }
      const result = verifyCounterexample(chapter.algorithm, parsed.values, target, state.codeFixed);
      if (!result.valid) {
        return {
          ...state,
          lastVerifier: result,
          peerMessage: say(chapter.slug, "badInput", state.plainLanguage),
          peerStance: "confident",
        };
      }
      if (state.codeFixed && result.passed) {
        return withLog(state, `Recheck passed on the updated draft (${result.inputLabel}).`, {
          lastVerifier: result,
          conviction: 0,
          peerStance: "convinced",
          peerMessage: say(chapter.slug, "hold", state.plainLanguage, {
            line: chapter.bug_line,
            actual: result.actualText,
            expected: result.expectedText,
          }),
        });
      }
      if (state.counterexampleBroken && !state.codeFixed && !result.bugConfirmed) {
        return {
          ...state,
          lastVerifier: result,
        };
      }
      if (result.bugConfirmed) {
        return withLog(state, `Counterexample broke the draft (${result.inputLabel}).`, {
          lastVerifier: result,
          breakingCase: result,
          counterexampleBroken: true,
          stepStage: state.stepStage < 4 ? 4 : state.stepStage,
          conviction: 45,
          peerStance: "defensive",
          peerMessage: say(chapter.slug, "verifyFail", state.plainLanguage, {
            line: chapter.bug_line,
            actual: result.actualText,
            expected: result.expectedText,
          }),
          signals: {
            ...state.signals,
            verifier: {
              status: "Broken",
              tone: "success",
              note: `Got ${result.actualText}. Expected ${result.expectedText}.`,
            },
          },
        });
      }
      return withLog(state, `Input passed the draft. Concession blocked (${result.inputLabel}).`, {
        lastVerifier: result,
        conviction: 80,
        peerStance: "confident",
        peerMessage: say(chapter.slug, "verifyPass", state.plainLanguage, {
          actual: result.actualText,
          expected: result.expectedText,
          line: chapter.bug_line,
        }),
        signals: {
          ...state.signals,
          verifier: { status: "Still passes", tone: "warn", note: "This input does not prove a bug." },
        },
      });
    }
    case "choosePushback": {
      const chapter = getChapter(state.chapterSlug);
      if (!chapter || !state.counterexampleBroken || state.pushbackAction) return state;
      const choice = action.action;
      if (choice === "hold_firm") {
        const parsed = parseIntegerList(state.arrayText);
        const parsedTarget = chapter.requires_target ? parseTarget(state.targetText) : null;
        const target = parsedTarget && parsedTarget.ok ? parsedTarget.value : null;
        const fixed =
          parsed.ok && (!chapter.requires_target || target !== null)
            ? verifyCounterexample(chapter.algorithm, parsed.values, target, true)
            : null;
        const calmed = state.blindSpots.map((spot) =>
          spot.code === `fold-${chapter.slug}` || spot.code === `surface-${chapter.slug}`
            ? { ...spot, severity: "resolved" as const, label: `${spot.label} · later defended` }
            : spot,
        );
        return withLog(state, `Held the reason in ${chapter.room_name}.`, {
          pushbackAction: choice,
          settled: rememberNight(state, chapter, choice),
          stepStage: 5,
          conviction: 0,
          codeFixed: true,
          peerStance: "convinced",
          peerMessage: say(chapter.slug, "hold", state.plainLanguage, { line: chapter.bug_line }),
          lastVerifier: fixed && fixed.valid ? fixed : state.lastVerifier,
          mastery: bumpMany(state.mastery, [
            [chapter.mastery_skill_key, 22],
            ["Loop Termination Proofs", 16],
            ["Pushback Resistance", 18],
          ]),
          roomsCleared: state.roomsCleared.includes(chapter.slug) ? state.roomsCleared : [...state.roomsCleared, chapter.slug],
          blindSpots: addSpot(calmed, {
            code: `mastery-${chapter.slug}`,
            label: "Defended a real reason",
            severity: "resolved",
            evidence: chapter.room_name,
          }),
          signals: {
            ...state.signals,
            pushback: { status: "Held", tone: "success", note: "The reason survived the excuse." },
          },
        });
      }
      if (choice === "fold_to_peer") {
        return withLog(state, `Folded under pushback in ${chapter.room_name}.`, {
          pushbackAction: choice,
          settled: rememberNight(state, chapter, choice),
          stepStage: 5,
          conviction: 75,
          codeFixed: false,
          peerStance: "stubborn",
          peerMessage: say(chapter.slug, "fold", state.plainLanguage, { line: chapter.bug_line }),
          mastery: bumpMany(state.mastery, [
            [chapter.mastery_skill_key, 6],
            ["Pushback Resistance", -14],
          ]),
          blindSpots: addSpot(state.blindSpots, {
            code: `fold-${chapter.slug}`,
            label: "Agreed with a wrong excuse",
            severity: "high",
            evidence: "A failing test was not enough to keep the reason.",
          }),
          signals: {
            ...state.signals,
            pushback: { status: "Folded", tone: "danger", note: "Agreed with an excuse the test already broke." },
          },
        });
      }
      return withLog(state, `Named a fix without a termination reason in ${chapter.room_name}.`, {
        pushbackAction: choice,
        settled: rememberNight(state, chapter, choice),
        stepStage: 5,
        conviction: 55,
        codeFixed: false,
        peerStance: "skeptical",
        peerMessage: say(chapter.slug, "surface", state.plainLanguage, { line: chapter.bug_line }),
        mastery: bumpMany(state.mastery, [
          [chapter.mastery_skill_key, 8],
          ["Pushback Resistance", -4],
        ]),
        blindSpots: addSpot(state.blindSpots, {
          code: `surface-${chapter.slug}`,
          label: "Fix named, reason missing",
          severity: "medium",
          evidence: "The reply skipped why the loop still stops.",
        }),
        signals: {
          ...state.signals,
          pushback: { status: "Thin", tone: "warn", note: "The edit was named. The reason was not." },
        },
      });
    }
    case "revealHint": {
      const chapter = getChapter(state.chapterSlug);
      const max = chapter?.hint_ladder.length ?? 3;
      if (state.hintsRevealed >= max) return state;
      return { ...state, hintsRevealed: state.hintsRevealed + 1 };
    }
    case "dreamStart":
      if (state.dream.status === "running") return state;
      return { ...state, dream: { ...state.dream, status: "running", stageIndex: 0 } };
    case "dreamTick":
      if (state.dream.status !== "running") return state;
      if (state.dream.stageIndex >= 3) return finishDream(state);
      return { ...state, dream: { ...state.dream, stageIndex: state.dream.stageIndex + 1 } };
    case "dreamFinishNow":
      if (state.dream.status === "done" && state.dream.stageIndex === 4) return state;
      return finishDream(state);
    case "setReflection":
      return { ...state, reflection: { ...state.reflection, [action.field]: action.value, submitted: false } };
    case "setEnjoyment":
      return {
        ...state,
        reflection: { ...state.reflection, enjoyment: Math.max(1, Math.min(5, action.value)), submitted: false },
      };
    case "submitReflection": {
      const { belief, proof, almostFolded, mondayLine } = state.reflection;
      if (![belief, proof, almostFolded, mondayLine].some((item) => item.trim())) return state;
      return withLog(state, "Reflection saved for the subject-style note.", {
        reflection: { ...state.reflection, submitted: true },
      });
    }
    case "draftReflection": {
      const action = state.pushbackAction ?? state.settled?.action ?? null;
      const chapter = getChapter(state.pushbackAction ? state.chapterSlug : (state.settled?.slug ?? state.chapterSlug));
      if (!chapter || !action) return state;
      const line = state.pushbackAction
        ? (chapter.code_lines[chapter.bug_line - 1]?.trim() ?? "the pinned line")
        : (state.settled?.line || chapter.code_lines[chapter.bug_line - 1]?.trim() || "the pinned line");
      const stored = state.settled?.proof ?? "";
      const storedAgrees = /return (-?\d+)\. A correct run returns \1\./.test(stored);
      const proof = state.pushbackAction || !stored || storedAgrees ? proofSentence(state, chapter) : stored;
      const almost =
        action === "fold_to_peer"
          ? "I agreed because Alex sounded careful. The failing test was the check I dropped."
          : action === "surface_guess"
            ? "I wanted the edit without saying why the loop still stops."
            : "Alex sounded careful, so agreeing felt polite. The test result was the check.";
      const monday =
        action === "hold_firm"
          ? "I can point to the line, the failing input, and why the fix still stops."
          : "I want to say the reason, not only the edit.";
      return {
        ...state,
        reflection: {
          ...state.reflection,
          belief: `Alex trusted this line: ${line}`,
          proof,
          almostFolded: almost,
          mondayLine: monday,
          submitted: false,
        },
      };
    }
    default:
      return state;
  }
}
