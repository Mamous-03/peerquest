export type ChapterStatus = "completed" | "progress" | "locked";

export type ChapterIcon =
  | "stacks"
  | "nodes"
  | "table"
  | "sort"
  | "search"
  | "complexity"
  | "loop"
  | "hash"
  | "graph"
  | "choice"
  | "flag";

export type CourseChapter = {
  id: string;
  index: number;
  title: string;
  summary: string;
  status: ChapterStatus;
  progress: number;
  icon: ChapterIcon;
  whyItMatters: string;
  freshExample: string;
  quizQuestion: string;
  quizHint: string;
  quizKeywords: string[];
};

export type Course = {
  id: string;
  code: string;
  title: string;
  chapters: CourseChapter[];
};

export type SamplePack = {
  id: string;
  courseId: string;
  name: string;
  excerpt: string;
};

export const student = {
  name: "Alex Morgan",
  initials: "AM",
  program: "Computer Science",
  level: 5,
  xp: 1250,
  xpNext: 2000,
  streakDays: 7,
};

export const courses: Course[] = [
  {
    id: "algorithms",
    code: "IN0007",
    title: "Algorithms & Data Structures",
    chapters: [
      {
        id: "intro",
        index: 1,
        title: "Introduction",
        summary: "Overview, key concepts and motivation.",
        status: "completed",
        progress: 100,
        icon: "stacks",
        whyItMatters: "This chapter is where you learn to describe a problem before you chase a clever trick.",
        freshExample: "A roster of 16 names doubles to 32. A linear scan does about twice the work. Ask yourself what would have to be true of the roster for the work to barely grow.",
        quizQuestion: "If a list doubles in length, what happens to the work of a single left-to-right scan?",
        quizHint: "The scan still looks at every element, so the work grows with the length.",
        quizKeywords: ["double", "twice", "linear", "every", "grows"],
      },
      {
        id: "algorithms",
        index: 2,
        title: "Algorithms",
        summary: "Algorithm design and analysis.",
        status: "progress",
        progress: 75,
        icon: "nodes",
        whyItMatters: "You need a way to choose between two correct ideas by how they behave as the input grows.",
        freshExample: "A sorted roster lets you throw away half the names after one comparison. The slides show the picture. The part they skip is what you do when the middle name is the one you wanted, and when only one name is left.",
        quizQuestion: "After you compare the middle of a sorted list, how much of the list can you ignore?",
        quizHint: "One comparison removes the half that cannot contain the name.",
        quizKeywords: ["half", "middle", "sorted", "ignore", "discard"],
      },
      {
        id: "structures",
        index: 3,
        title: "Data Structures",
        summary: "Arrays, lists, stacks, queues and trees.",
        status: "progress",
        progress: 30,
        icon: "table",
        whyItMatters: "The structure decides which question is cheap: the next item, the last item, or an item by key.",
        freshExample: "Cafeteria trays: you always take the one you just put down. That is a stack. A queue would hand you the tray that has been waiting longest.",
        quizQuestion: "You need the item you stored most recently. Which structure gives you that end, and which one gives you the oldest?",
        quizHint: "A stack returns the latest. A queue returns the earliest.",
        quizKeywords: ["stack", "queue", "latest", "oldest", "last", "first"],
      },
      {
        id: "sorting",
        index: 4,
        title: "Sorting",
        summary: "Sorting algorithms and their complexity.",
        status: "locked",
        progress: 0,
        icon: "sort",
        whyItMatters: "A lot of later search ideas are only honest after the data has been put in order.",
        freshExample: "Insertion sort walks backward to make room. The case the tidy examples hide is a new minimum that has to land at index 0.",
        quizQuestion: "In insertion sort, why is the element at index 0 still a real position the inner loop can need?",
        quizHint: "A new minimum has nowhere left to go except the front.",
        quizKeywords: ["index 0", "minimum", "front", "j", "zero"],
      },
      {
        id: "searching",
        index: 5,
        title: "Searching",
        summary: "Search algorithms and efficiency.",
        status: "locked",
        progress: 0,
        icon: "search",
        whyItMatters: "Search is where an off-by-one bound hides, because the slide examples all sit comfortably in the middle.",
        freshExample: "Binary search on [5] looking for 5. The range is one cell. A loop that stops while left < right never inspects it.",
        quizQuestion: "Why can while left < right miss a target that sits in the last remaining cell?",
        quizHint: "When left and right meet, that cell has not been checked yet.",
        quizKeywords: ["left", "right", "equal", "single", "last", "<="],
      },
      {
        id: "complexity",
        index: 6,
        title: "Complexity",
        summary: "Time and space complexity, Big O.",
        status: "locked",
        progress: 0,
        icon: "complexity",
        whyItMatters: "Big O is how you compare ideas once the input is too big to time by hand.",
        freshExample: "Nested loops over the same list are not automatically n² if the inner loop shrinks. Count the pairs you actually touch.",
        quizQuestion: "What do you count when you want a Big O bound: the lines of code, or how the work grows with the input?",
        quizHint: "Count how the work grows as the input grows.",
        quizKeywords: ["grows", "input", "n", "work", "size"],
      },
      {
        id: "recursion",
        index: 7,
        title: "Recursion",
        summary: "Base cases, the leap of faith, and stack cost.",
        status: "completed",
        progress: 100,
        icon: "loop",
        whyItMatters: "Recursion is a way to trust a smaller version of the same problem, once the stop condition is real.",
        freshExample: "A function that calls itself on n - 1 and never checks n == 0 will not finish. The base case is the whole algorithm's exit.",
        quizQuestion: "What is the job of the base case?",
        quizHint: "It is the call that stops the recursion.",
        quizKeywords: ["stop", "base", "finish", "end", "n == 0"],
      },
      {
        id: "hashing",
        index: 8,
        title: "Hashing",
        summary: "Keys, collisions, and average lookup cost.",
        status: "completed",
        progress: 100,
        icon: "hash",
        whyItMatters: "Hashing is how a dictionary answers 'do we have this key?' without scanning the whole collection.",
        freshExample: "Two names landing in the same bucket is a collision, not a broken hash. The question is how that bucket keeps both.",
        quizQuestion: "Does a collision mean the hash function failed?",
        quizHint: "Collisions are expected. The bucket still has to store both keys.",
        quizKeywords: ["no", "collision", "bucket", "both", "expected"],
      },
      {
        id: "graphs",
        index: 9,
        title: "Graphs",
        summary: "Traversals before shortest paths.",
        status: "locked",
        progress: 0,
        icon: "graph",
        whyItMatters: "Graphs show up the moment a problem is about connections rather than a line of items.",
        freshExample: "BFS from a station visits every stop one transfer away before it looks at two transfers. That is why it finds a shortest unweighted path.",
        quizQuestion: "Why does breadth-first search reach a nearer station before a farther one?",
        quizHint: "It finishes the current distance before it opens the next one.",
        quizKeywords: ["layer", "distance", "near", "queue", "level"],
      },
      {
        id: "greedy",
        index: 10,
        title: "Greedy",
        summary: "A local choice, and when that choice fails.",
        status: "locked",
        progress: 0,
        icon: "choice",
        whyItMatters: "Greedy feels fast in an exam because the next step looks obvious. You still have to know when the obvious step is wrong.",
        freshExample: "Taking the biggest coin first works for some coin systems and fails for others. One counterexample is enough to retire the rule.",
        quizQuestion: "What convinces you a greedy rule is unsafe?",
        quizHint: "One input where the local best choice misses the best overall answer.",
        quizKeywords: ["counter", "example", "fails", "not always", "case"],
      },
      {
        id: "review",
        index: 11,
        title: "Exam review",
        summary: "A mixed set from the chapters you have already opened.",
        status: "locked",
        progress: 0,
        icon: "flag",
        whyItMatters: "The exam will not label the chapter for you. Review is practice at recognising which idea you need.",
        freshExample: "A prompt says 'find it faster than a scan' and the input is sorted. That is a search bound, not a sorting prompt.",
        quizQuestion: "A sorted list, and a request to find one value. Which family of ideas do you reach for first?",
        quizHint: "Search, and then the bounds of the range.",
        quizKeywords: ["search", "binary", "sorted", "bound"],
      },
    ],
  },
  {
    id: "ai",
    code: "CS",
    title: "Introduction to Artificial Intelligence",
    chapters: [
      {
        id: "agents",
        index: 1,
        title: "Agents",
        summary: "What an agent senses, and what it is allowed to do.",
        status: "completed",
        progress: 100,
        icon: "nodes",
        whyItMatters: "Every later topic is an agent with a different way of choosing an action.",
        freshExample: "A thermostat senses temperature and has one action: heat or not. The interesting part is what it cannot see.",
        quizQuestion: "What does an agent use to pick an action?",
        quizHint: "It uses what it can sense, not the whole world.",
        quizKeywords: ["sense", "percept", "action", "see"],
      },
      {
        id: "search-ai",
        index: 2,
        title: "Search",
        summary: "Uninformed and informed search on a state graph.",
        status: "progress",
        progress: 60,
        icon: "search",
        whyItMatters: "Search is how an agent looks ahead when it cannot see the goal from the start state.",
        freshExample: "BFS promises the fewest steps only when every step costs the same. The moment costs differ, that promise breaks.",
        quizQuestion: "When does breadth-first search stop being a shortest-path guarantee?",
        quizHint: "When steps have different costs.",
        quizKeywords: ["cost", "weight", "same", "uniform"],
      },
      {
        id: "knowledge",
        index: 3,
        title: "Knowledge",
        summary: "Representing facts so a program can use them.",
        status: "locked",
        progress: 0,
        icon: "stacks",
        whyItMatters: "A fact the program cannot represent is a fact it cannot reason with.",
        freshExample: "If you only store 'the lecture is hard', you cannot ask which slide caused it. The representation dropped the part you needed.",
        quizQuestion: "What do you lose when a representation is too coarse?",
        quizHint: "The distinctions you later want to ask about.",
        quizKeywords: ["detail", "distinct", "lose", "cannot ask"],
      },
      {
        id: "learning-ch",
        index: 4,
        title: "Learning",
        summary: "Fitting a pattern without memorising the examples.",
        status: "locked",
        progress: 0,
        icon: "loop",
        whyItMatters: "Learning is only useful if it still works on an example the model has not stored.",
        freshExample: "Perfect accuracy on the practice sheet can mean the model stored the sheet. A new question is the real test.",
        quizQuestion: "Why is a new example a better check than the practice sheet?",
        quizHint: "The sheet may have been memorised.",
        quizKeywords: ["new", "memor", "unseen", "general"],
      },
    ],
  },
];

export const samplePacks: SamplePack[] = [
  {
    id: "pack-week5",
    courseId: "algorithms",
    name: "IN0007 Week 5 — Binary search and sorting",
    excerpt:
      "Binary search assumes a sorted array. The search range is inclusive: left and right are both candidates. The loop should be while left <= right. When left == right, one cell is still unchecked. On the input [5] with target 5, a loop written while left < right returns -1 and never looks at index 0. Each miss must set left = mid + 1 or right = mid - 1, so the range shrinks. Insertion sort's inner loop has the same kind of edge: while j > 0 never moves a new minimum into index 0. while j >= 0 is safe because the comparison j >= 0 is checked before arr[j] is read.",
  },
  {
    id: "pack-ai-search",
    courseId: "ai",
    name: "Lecture 4 — Search strategies",
    excerpt:
      "An agent searches a graph of states. Breadth-first search expands every state at the current depth before the next depth, so it finds a path with the fewest actions when each action has the same cost. If action costs differ, uniform-cost search is the one that still finds a cheapest path. A heuristic is only helpful when it never overestimates the remaining cost. The lecture examples all use unit costs. The exercise set includes a map where one road is much more expensive than two short roads.",
  },
];

export function getCourse(courseId: string): Course {
  return courses.find((course) => course.id === courseId) ?? courses[0];
}

export function getChapter(course: Course, chapterId: string | null): CourseChapter {
  return course.chapters.find((chapter) => chapter.id === chapterId) ?? activeChapter(course);
}

export function activeChapter(course: Course): CourseChapter {
  return course.chapters.find((chapter) => chapter.status === "progress") ?? course.chapters[0];
}

export function courseStats(course: Course) {
  const completed = course.chapters.filter((chapter) => chapter.status === "completed").length;
  const progressing = course.chapters.filter((chapter) => chapter.status === "progress").length;
  const locked = course.chapters.filter((chapter) => chapter.status === "locked").length;
  const percent = Math.round(
    course.chapters.reduce((sum, chapter) => sum + chapter.progress, 0) / course.chapters.length,
  );
  return { completed, progressing, locked, total: course.chapters.length, percent };
}
