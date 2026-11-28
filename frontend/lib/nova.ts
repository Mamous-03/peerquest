import type { Course, CourseChapter, SamplePack } from "@/data/learning";

export type NovaMemory = {
  intent: "idle" | "bored-why" | "bored-follow" | "quiz" | "material";
  reason: "repeat" | "why" | "stuck" | "lecture" | "notes" | null;
};

export type MaterialSnippet = {
  name: string;
  excerpt: string;
};

export type NovaResult = {
  text: string;
  chips: string[];
  memory: NovaMemory;
};

const emptyMemory: NovaMemory = { intent: "idle", reason: null };

function clean(text: string) {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function isBored(text: string) {
  return (
    /\b(bored|boring|boredom|unmotivated|demotivated)\b/i.test(text) ||
    /don'?t (want|feel like) (to )?(stud|do this|read)/i.test(text) ||
    /sick of (studying|this course|the slides|the notes|this)/i.test(text) ||
    /can'?t (focus|be bothered|concentrate)/i.test(text) ||
    /(no|zero) motivation/i.test(text) ||
    /tired of (studying|the slides|these notes|rereading|this chapter)/i.test(text) ||
    /\bi am boring\b/i.test(text)
  );
}

function reasonFrom(text: string): NovaMemory["reason"] {
  const value = clean(text);
  if (/repeat|already know|nothing new|same thing|familiar/.test(value)) return "repeat";
  if (/why (this|it|does it) matter|pointless|useless|don'?t care|doesn'?t matter|feel empty|no point/.test(value)) return "why";
  if (/stuck|avoid|lost|don'?t get|do not get|confused|too hard|giving up/.test(value)) return "stuck";
  if (/lecture|professor|class |couldn'?t follow|lost the thread|went too fast|hard to follow/.test(value)) return "lecture";
  if (/notes|slides|reread|same pages|pdf|handout|material/.test(value)) return "notes";
  return null;
}

function materialHit(text: string, materials: MaterialSnippet[]) {
  const value = clean(text);
  const named = materials.find((item) => value.includes(clean(item.name).slice(0, 18)));
  if (named) return named;
  if (/my (notes|slides|files|pdf|upload|materials|pack)|the (notes|slides|file|pdf|handout)|what i uploaded|course (file|material|pack)/.test(value)) {
    return materials[materials.length - 1] ?? null;
  }
  return null;
}

function quote(excerpt: string) {
  const sentences = excerpt.split(/(?<=\.)\s/).filter(Boolean);
  const interesting = sentences.find((sentence) => /while|index 0|<=|miss|cost/.test(sentence)) ?? sentences[0] ?? excerpt;
  const follow = sentences[sentences.indexOf(interesting) + 1];
  const text = follow && interesting.length < 160 ? `${interesting} ${follow}` : interesting;
  return text.length > 320 ? `${text.slice(0, 317)}…` : text;
}

function followUp(
  reason: NovaMemory["reason"],
  message: string,
  chapter: CourseChapter,
  materials: MaterialSnippet[],
): NovaResult {
  const value = clean(message);
  const note = materials[materials.length - 1];

  if (/show me that example|skip what i know|one question only|ask me a real question|a second question/.test(value)) {
    return {
      text: `Here is the example I would actually use for ${chapter.title}: ${chapter.freshExample} Before I add anything else, what do you think happens?`,
      chips: ["Let me try an answer", "Use my notes instead"],
      memory: { intent: "quiz", reason },
    };
  }

  if (/the definition/.test(value)) {
    return {
      text: `${chapter.summary} That is the definition the lecture is willing to say. The part worth your time is the edge it leaves out: ${chapter.freshExample} Which word in that still feels slippery?`,
      chips: ["Ask me about that edge", "I want a smaller step"],
      memory: { intent: "bored-follow", reason },
    };
  }

  if (/worked example|a worked example|the first exercise/.test(value)) {
    return {
      text: `Let's do one exercise, not a tour of the chapter. ${chapter.quizQuestion} Answer in a sentence. I will stay on that sentence with you.`,
      chips: ["Let me try an answer"],
      memory: { intent: "quiz", reason },
    };
  }

  if (/couldn'?t repeat|lost it|i had the idea/.test(value)) {
    return {
      text: `Then we start smaller than the lecture did. Say ${chapter.title} in one plain sentence, even a rough one. I will tell you the single piece I would add, and then ask you to use it.`,
      chips: ["Let me try an answer", "Show the note"],
      memory: { intent: "quiz", reason },
    };
  }

  if (/use my (notes|uploaded notes)|look at my notes|ask me about my notes|connect it to my notes|show the note/.test(value)) {
    if (!note) {
      return {
        text: `I still don't have your course files for this. Upload the pack, or add the sample ${chapter.title.toLowerCase()} notes, and I will ask you about a real paragraph instead of a general tip.`,
        chips: ["One question only"],
        memory: { intent: "material", reason },
      };
    }
    return {
      text: `From ${note.name}: “${quote(note.excerpt)}” What in that paragraph did you glide past? Point at a sentence and we will only talk about that sentence.`,
      chips: ["Quiz me on that paragraph", "That part felt pointless"],
      memory: { intent: "material", reason },
    };
  }

  if (reason === "why" && /still feels empty|empty/.test(value)) {
    return {
      text: `Then I won't pretend the exam is a personality. ${chapter.whyItMatters} If that still doesn't connect, tell me what you wish this course helped you do. We'll hang the next example on that, not on a slogan.`,
      chips: ["Ask me a real question", "Look at my notes"],
      memory: { intent: "bored-follow", reason },
    };
  }

  return {
    text: `Stay with ${chapter.title} for a minute. ${chapter.quizQuestion}`,
    chips: ["Let me try an answer", note ? "Use my notes instead" : "Add my course files"],
    memory: { intent: "quiz", reason },
  };
}

function reasonReply(reason: NonNullable<NovaMemory["reason"]>, chapter: CourseChapter, materials: MaterialSnippet[]): NovaResult {
  const note = materials.length ? ` I can see ${materials[materials.length - 1].name} when you want to point at a real page.` : "";
  if (reason === "repeat") {
    return {
      text: `Then another lap of the same slides will make it worse. In ${chapter.title}, what already feels familiar? Tell me that piece and we will skip it. The example I would put in its place is this: ${chapter.freshExample}${note}`,
      chips: ["Skip what I know", "Show me that example", "Look at my notes"],
      memory: { intent: "bored-follow", reason },
    };
  }
  if (reason === "why") {
    return {
      text: `Fair. “Because it is on the exam” is a thin reason to care. ${chapter.whyItMatters} Does that match anything you actually want to be able to do, or does it still feel empty?${note}`,
      chips: ["It still feels empty", "Ask me a real question", "Connect it to my notes"],
      memory: { intent: "bored-follow", reason },
    };
  }
  if (reason === "stuck") {
    return {
      text: `Avoiding it usually means one step is missing, not that you don't care. Where did ${chapter.title} stop making sense?${note}`,
      chips: ["The definition", "A worked example", "The first exercise"],
      memory: { intent: "bored-follow", reason },
    };
  }
  if (reason === "lecture") {
    return {
      text: `Lectures move on while you are still on the previous sentence. What was the last idea in ${chapter.title} you could repeat in your own words? We will start one step after that, not back at the title slide.${note}`,
      chips: ["I couldn't repeat any of it", "I had the idea, then lost it", "Use my uploaded notes"],
      memory: { intent: "bored-follow", reason },
    };
  }
  return {
    text: `Rereading the same pages is how this kind of boredom wins. ${note || "Upload the notes and I will ask about one paragraph, not the whole deck."} Which part made you glaze over?`,
    chips: note ? ["Ask me about my notes", "One question only"] : ["Add my course files", "One question only"],
    memory: { intent: "bored-follow", reason },
  };
}

export function greeting(course: Course, chapter: CourseChapter, materials: MaterialSnippet[]): NovaResult {
  const files = materials.length
    ? ` I already have ${materials.map((item) => item.name).join(" and ")}.`
    : " If you upload the course pack, I will stay inside those pages with you.";
  return {
    text: `Hey. You're in ${course.title}, on ${chapter.title}. I won't hand you the answer, and I won't send you off to do something else. What's going on with the work today?${files}`,
    chips: ["I'm bored with studying", "Quiz me on this chapter", "Let's use my course files"],
    memory: emptyMemory,
  };
}

export function novaReply(
  message: string,
  memory: NovaMemory,
  course: Course,
  chapter: CourseChapter,
  materials: MaterialSnippet[],
): NovaResult {
  const value = clean(message);
  const file = materialHit(message, materials);

  if (memory.intent === "quiz" || /let me try an answer/.test(value)) {
    const hit = chapter.quizKeywords.some((keyword) => value.includes(keyword.toLowerCase()));
    const noteWords = ["left", "right", "equal", "cell", "unchecked", "index", "minimum", "cost", "collision"];
    const noteHit =
      materials.length > 0 &&
      noteWords.filter((word) => value.includes(word) && materials.some((item) => item.excerpt.toLowerCase().includes(word))).length >= 2;
    if (hit || noteHit) {
      return {
        text: noteHit && !hit
          ? `Yes. That's the claim in your notes: the last cell still has to be checked when the two ends meet. The pack writes that as while left <= right. Want to try it on a one-element array, or stay with ${chapter.title}?`
          : `Yes. That is the piece ${chapter.title} is actually about. ${chapter.quizHint} Want a second question, or do you want to stay here until it feels less slippery?`,
        chips: ["A second question", "Stay on this"],
        memory: { intent: "bored-follow", reason: memory.reason },
      };
    }
    if (value.length < 8 || /let me try an answer|idk|i don't know|dont know/.test(value)) {
      return {
        text: `${chapter.quizQuestion} Even a rough guess is useful. ${chapter.quizHint}`,
        chips: ["Let me try an answer", "Show the note"],
        memory: { intent: "quiz", reason: memory.reason },
      };
    }
    return {
      text: `I heard you. I would still push on one detail: ${chapter.quizHint} How would you say that in your own words?`,
      chips: ["Let me try an answer", "Show the note"],
      memory: { intent: "quiz", reason: memory.reason },
    };
  }

  if (memory.intent === "bored-follow" && memory.reason) {
    return followUp(memory.reason, message, chapter, materials);
  }

  if (memory.intent === "bored-why" || (isBored(message) && reasonFrom(message))) {
    const reason = reasonFrom(message);
    if (reason) return reasonReply(reason, chapter, materials);
  }

  if (isBored(message) || memory.intent === "bored-why") {
    return {
      text: memory.intent === "bored-why"
        ? `I can work with that. Which of these is closest to the bored feeling, so I don't guess wrong and waste the sitting?`
        : `Yeah. That feeling is real, and another highlight-the-slides plan will not fix it. Before I suggest anything, what kind of bored is this? Is ${chapter.title} repeating something you already get, does it feel pointless, are you stuck and avoiding it, or did the lecture go past you?`,
      chips: [
        "It repeats what I already know",
        "I don't see why it matters",
        "I'm stuck, so I'm avoiding it",
        "The lecture was hard to follow",
        "I'm tired of these same notes",
      ],
      memory: { intent: "bored-why", reason: null },
    };
  }

  if (/quiz me|test me|one question|practice question/.test(value)) {
    return {
      text: `One question from ${chapter.title}, then we stop. ${chapter.quizQuestion}`,
      chips: ["Let me try an answer"],
      memory: { intent: "quiz", reason: memory.reason },
    };
  }

  if (file) {
    return {
      text: `Let's use ${file.name}, not a generic explanation. “${quote(file.excerpt)}” What do you want to do with that paragraph: unpack a sentence, or answer one question about it?`,
      chips: ["Unpack a sentence", "Quiz me on that paragraph"],
      memory: { intent: "material", reason: memory.reason },
    };
  }

  if (/use my course files|my course files|upload|add my course/.test(value)) {
    if (!materials.length) {
      return {
        text: `I don't have your files yet. Upload the course pack, slides, or notes, and name the section you want. I will ask about that section instead of talking about studying in general.`,
        chips: ["I'm bored with studying", "Quiz me on this chapter"],
        memory: { intent: "material", reason: null },
      };
    }
    const note = materials[materials.length - 1];
    return {
      text: `The latest file is ${note.name}. “${quote(note.excerpt)}” Which sentence should we stay on?`,
      chips: ["Quiz me on that paragraph", "That part felt pointless"],
      memory: { intent: "material", reason: null },
    };
  }

  if (/unpack a sentence|that part felt pointless|that paragraph/.test(value)) {
    const note = materials[materials.length - 1];
    if (!note) {
      return {
        text: `Point me at a file first. Once it's here, I'll take one sentence from it and ask you what that sentence is claiming.`,
        chips: ["Add my course files"],
        memory: { intent: "material", reason: null },
      };
    }
    return {
      text: `This is the claim I don't want us to skip: “${quote(note.excerpt)}” In your own words, what is it saying you have to check?`,
      chips: ["Let me try an answer"],
      memory: { intent: "quiz", reason: memory.reason },
    };
  }

  if (/^(hi|hey|hello|yo|good evening|good morning)\b/.test(value)) {
    return greeting(course, chapter, materials);
  }

  return {
    text: `I'm with you on ${chapter.title}. ${chapter.whyItMatters} Do you want to unpack a specific part of it, or is the real problem that you don't feel like doing it?`,
    chips: ["I'm bored with studying", "Quiz me on this chapter", materials.length ? "Let's use my course files" : "Add my course files"],
    memory: emptyMemory,
  };
}

export function materialAck(pack: Pick<SamplePack, "name" | "excerpt">, chapter: CourseChapter): string {
  return `Got ${pack.name}. I can see this much of it: “${quote(pack.excerpt)}” We can use it while we work on ${chapter.title}. Which part should we start with?`;
}
