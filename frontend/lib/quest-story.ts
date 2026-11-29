import type { RoadmapMission, RoadmapWeek } from "@/lib/api";

const vaultStory = {
  trace: {
    title: "The Signal in the Dark",
    scene: "The vault goes dark. A distress signal blinks somewhere on a row of numbered lights, and the Glitch Hound is already in the corridor. Alex holds up a cracked scanner. “Pick a light. I’ll check whichever one you point to.”",
    task: "Trace the scanner’s search one step at a time to find the signal.",
    cleared: "The scanner catches the signal. A door slides open, and the light leads you to a broken bridge.",
    assisted: "Alex follows the sample trace and marks the signal on your map. The light points across a bridge with missing panels.",
  },
  patch: {
    title: "A Bridge Made of Code",
    scene: "The signal leads across a gap. A few panels flicker on, then go dark in the wrong order. The bridge control has fallen apart, and Alex slides the loose pieces of code across the console to you.",
    task: "Put the bridge code back in order and run its safety tests before you cross.",
    cleared: "The last panel clicks into place. You and Alex sprint across just before the Hound reaches the bridge.",
    assisted: "You and Alex fit the sample patch into the controls. The bridge steadies just long enough to reach the far side.",
  },
  teach_alex: {
    title: "Two Hands on the Lock",
    scene: "Across the bridge, the next lock needs two operators. Alex has one hand on the switch and hesitates. “If both ends point to the same spot, won’t the scanner get stuck?” Footsteps echo behind you.",
    task: "Choose the rule that keeps the search safe and explain it in your own words so Alex can work the lock with you.",
    cleared: "Alex repeats the rule back to you and throws the switch. A light comes on behind the final door.",
    assisted: "You read through the example with Alex. He tries the rule on the lock, and a light comes on behind the final door.",
  },
  dreamer_boss: {
    title: "The Lock That Learns",
    scene: "The vault’s Dreamer has been watching what you tried along the way. It hands Alex a final draft built around a mistake the two of you might still make. His code controls the exit, and he’s sure it works.",
    task: "Pin the suspect line, break the draft with a real test, and use the result to defend your fix.",
    cleared: "The exit opens. Alex grabs the scanner on the way out. “Next time,” he says, “we test the small cases first.”",
    assisted: "",
  },
} satisfies Record<RoadmapMission["mission_type"], {
  title: string;
  scene: string;
  task: string;
  cleared: string;
  assisted: string;
}>;

type MissionType = RoadmapMission["mission_type"];
type Recall = { question: string; answer: string };
type LearningScene = { application: string; recall: Recall };

const searchLessons: Record<MissionType, LearningScene> = {
  trace: {
    application: "Alex taps the scanner. “A warehouse sorts its inventory by item number. We can find one part in a huge list by checking the middle and crossing off half the list each time.”",
    recall: {
      question: "You’re looking for 8 in [2, 4, 6, 8, 10]. You check 6 first. Which positions can you rule out?",
      answer: "Rule out 6 and everything to its left. In a sorted list, those numbers are all smaller than 8. Search positions 3 and 4 next.",
    },
  },
  patch: {
    application: "“A stock lookup that works on a full shelf can still miss the last item,” Alex says. “Let’s check what happens when there’s only one left.”",
    recall: {
      question: "What happens when binary search uses left < right on [7] with target 7?",
      answer: "Both bounds start at 0, so 0 < 0 is false and the loop skips the only item. Use left <= right when both end positions are included in the search.",
    },
  },
  teach_alex: {
    application: "The scanner report says an item is missing. Alex reaches for the reorder button. If one spot is still unchecked, that report could trigger an unnecessary order.",
    recall: {
      question: "When both bounds point to one remaining item and it’s the wrong number, why does the search stop?",
      answer: "The next update moves one bound past the midpoint. The left bound then exceeds the right bound, so no positions remain.",
    },
  },
  dreamer_boss: {
    application: "“Before we send this scanner back to the warehouse, we need proof,” Alex says. “One small test that fails on my version is more useful than a pile that passes.”",
    recall: {
      question: "What small test exposes a binary search that skips its last candidate?",
      answer: "Use [7] with target 7. A working search returns index 0. If Alex’s code returns -1, it skipped the only candidate.",
    },
  },
};

const practiceLessons: Record<string, { application: string; recalls: Partial<Record<MissionType, Recall>> }> = {
  bst_locate: {
    application: "A booking system can use an ordered search tree to find the next available time. The signposts narrow the search until you reach the first slot at or after the requested time.",
    recalls: {
      trace: { question: "The available times are 9, 12, and 16. Which time does a request for 10 find?", answer: "12. It’s the smallest available time that’s at least 10." },
      patch: { question: "An exact match for a splitter lives on the left. What goes wrong if the branch only goes left for smaller targets?", answer: "A target equal to the splitter goes right and can skip its own leaf. Include equality in the left branch." },
      teach_alex: { question: "Why does an exact match at a signpost still need a leaf check?", answer: "Signposts guide the search. In this tree the leaves hold the actual slots, so follow the right rule to reach the matching leaf." },
      dreamer_boss: { question: "What input distinguishes a branch that includes equality from one that skips it?", answer: "Request a key exactly equal to a splitter that also appears as a leaf in the left subtree. The lookup should return that exact key." },
    },
  },
  insertion_sort: {
    application: "Think of putting a new exam card into a small hand that’s already sorted. Slide larger cards over until there’s room for the new one.",
    recalls: {
      patch: { question: "When you insert 1 into [3, 1], which value must move?", answer: "Move 3 one position to the right, then put 1 at index 0. The loop must check index 0." },
      teach_alex: { question: "Why do we save the card before shifting the others?", answer: "Shifting can overwrite the card’s old position. Saving its value keeps it available for the final insertion." },
      dreamer_boss: { question: "What two-item input catches a sort that never checks index 0?", answer: "Try [2, 1]. A correct sort returns [1, 2], so the first item must move." },
    },
  },
  binary_search_first_occurrence: {
    application: "A log viewer needs the earliest entry when several events share the same timestamp. Finding any match could skip an earlier event.",
    recalls: {
      patch: { question: "In [3, 5, 5, 5, 9], the midpoint matches 5. What should you do next?", answer: "Save the matching position and keep searching to its left for an earlier 5." },
      teach_alex: { question: "Why keep the latest matching position as a backup while searching left?", answer: "If the remaining positions contain no earlier match, the saved position is still the correct answer." },
      dreamer_boss: { question: "What short input exposes a search that returns the midpoint as soon as it finds a match?", answer: "Use [2, 2, 2] with target 2. The first occurrence is index 0, even though the first midpoint is index 1." },
    },
  },
};

function lessonForMission(mission: RoadmapMission): LearningScene {
  const bossAlgorithms: Record<string, string> = {
    bst_locate_vault: "bst_locate",
    insertion_sort_gate: "insertion_sort",
    pushback_drill: "binary_search_first_occurrence",
  };
  const algorithm = mission.trace_puzzle?.algorithm ?? mission.patch_puzzle?.algorithm
    ?? mission.teach_puzzle?.algorithm ?? bossAlgorithms[mission.slug] ?? "binary_search";
  const lesson = practiceLessons[algorithm];
  const recall = lesson?.recalls[mission.mission_type];
  return lesson && recall ? { application: lesson.application, recall } : searchLessons[mission.mission_type];
}

export function questOpening(week: RoadmapWeek): string {
  return week.week_number === 1
    ? "You and Alex are testing a search scanner when the vault goes dark and the Glitch Hound wakes up. A blinking signal is your first clue."
    : week.subtitle;
}

export function missionStory(week: RoadmapWeek, mission: RoadmapMission) {
  const learning = lessonForMission(mission);
  if (week.week_number === 1) return { ...vaultStory[mission.mission_type], ...learning };

  return {
    ...learning,
    title: mission.title,
    scene: mission.story_beat,
    task: mission.mission_brief ?? "",
    cleared: {
      trace: "The last reading locks in. Alex pockets the marker and follows the light ahead.",
      patch: "The repaired mechanism clicks. You cross with Alex before it can jam again.",
      teach_alex: "Alex tries the rule one more time. A narrow passage opens toward the final door.",
      dreamer_boss: "The final door opens. Alex keeps the notes for the next quest.",
    }[mission.mission_type],
    assisted: "You and Alex work through the sample together. The mechanism gives way, and you make it through.",
  };
}

export function missionDestination(week: RoadmapWeek, mission: RoadmapMission): string {
  if (mission.mission_type === "dreamer_boss") {
    return `/desk/${encodeURIComponent(mission.chapter_id)}`;
  }
  const params = new URLSearchParams({
    week: String(week.week_number),
    mission: mission.mission_id,
    chapter: mission.chapter_id,
  });
  return `/play?${params}`;
}

export function canEnterMission(week: RoadmapWeek, mission: RoadmapMission): boolean {
  return !week.locked && !mission.locked && (
    mission.status === "completed" ||
    week.missions.every((earlier) => earlier.mission_number >= mission.mission_number || earlier.status === "completed")
  );
}
