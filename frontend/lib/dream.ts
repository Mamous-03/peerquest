import type { DreamOutcome, SessionState } from "./types";

export function computeDream(state: SessionState): {
  outcome: DreamOutcome;
  slug: string | null;
  summary: string;
  audit: string;
} {
  const action = state.pushbackAction;
  if (!action) {
    return {
      outcome: "incomplete",
      slug: null,
      summary: "Finish answering Alex before the dream cycle chooses the next room.",
      audit: "Dream cycle ran with too little evidence. No room unlocked.",
    };
  }

  if (action === "hold_firm") {
    if (state.chapterSlug === "insertion_sort_gate") {
      return {
        outcome: "path_a_mastery",
        slug: null,
        summary: "The index-0 boundary is yours. This is the week-5 checkpoint. Review your parameters before the exam.",
        audit: "Dream cycle kept the insertion-sort proof.",
      };
    }
    const fromDrill = state.chapterSlug === "pushback_drill";
    return {
      outcome: "path_a_mastery",
      slug: "insertion_sort_gate",
      summary: fromDrill
        ? "You kept your reason under pressure. Insertion Sort Gate is open."
        : "You defended the termination argument. Insertion Sort Gate is open.",
      audit: "Dream cycle opened Insertion Sort Gate.",
    };
  }

  if (state.chapterSlug === "pushback_drill") {
    return {
      outcome: action === "fold_to_peer" ? "path_b_sycophancy" : "path_b_surface",
      slug: null,
      summary: "The drill caught the same slip again. Replay the room and pick the reply you can prove.",
      audit: "Dream cycle kept the student in the pushback drill.",
    };
  }

  return {
    outcome: action === "fold_to_peer" ? "path_b_sycophancy" : "path_b_surface",
    slug: "pushback_drill",
    summary:
      action === "fold_to_peer"
        ? "You had a failing test, then agreed with a wrong excuse. The pushback drill is open."
        : "You named a change without saying why the loop stops. The pushback drill is open.",
    audit: "Dream cycle opened the Targeted Pushback Drill.",
  };
}
