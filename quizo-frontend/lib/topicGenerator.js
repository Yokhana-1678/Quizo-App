/**
 * Topic-Based Quiz & Live Poll Generator
 * - Fetches live encyclopedic knowledge for ANY topic via Quizo Backend (/api/sessions/topic-knowledge)
 * - Generates Easy / Medium / Tough multiple-choice questions for Quiz Mode
 * - Generates engaging, topic-tailored audience poll prompts & options for Poll Mode
 * - Includes built-in offline topic knowledge packs & smart fallback so ANY topic works reliably
 */

import { sessionApi } from "@/lib/api";
import { generateQuestionsFromSource } from "@/lib/quizGenerator";

const BUILTIN_TOPICS = {
  python: {
    title: "Python Programming",
    relatedTopics: ["Web Development", "Data Science", "Automation", "Machine Learning", "OOP & Decorators", "APIs & FastAPI"],
    text: [
      "Python: a high-level, general-purpose interpreted programming language designed with emphasis on code readability and significant indentation.",
      "Guido van Rossum: the Dutch programmer who created Python and first released it in 1991.",
      "Dynamic Typing: a Python feature where variable types are checked at runtime rather than requiring explicit compile-time declarations.",
      "List Comprehension: a concise Python syntax for creating a new list by applying an expression to each item in an iterable.",
      "Tuple: an ordered, immutable collection of elements in Python written using parentheses.",
      "Dictionary: a mutable Python mapping data structure that stores key-value pairs for fast O(1) average lookup.",
      "Decorator: a higher-order Python function that wraps another function to extend or modify its behavior without altering its source code.",
      "Generator: a Python function using the yield keyword to produce a lazy sequence of values one at a time without loading everything into memory.",
      "PEP 8: the official style guide for writing clean, consistent, and readable Python code.",
      "Virtual Environment: an isolated Python directory created with venv that keeps project-specific package dependencies separate from system libraries.",
      "What is the difference between a list and a tuple in Python? Lists are mutable and can be modified in place, whereas tuples are immutable after creation.",
      "What does the Global Interpreter Lock (GIL) do in CPython? It ensures only one native thread executes Python bytecode at a time to protect memory management.",
    ].join("\n"),
  },
  apple: {
    title: "Apple",
    relatedTopics: ["Nutrition & Health", "Apple Varieties", "iPhone & Hardware", "macOS & iOS", "Innovation & Design", "History"],
    text: [
      "Apple Inc.: an American multinational technology company headquartered in Cupertino, California that designs consumer electronics, software, and online services.",
      "Steve Jobs, Steve Wozniak, and Ronald Wayne: the three co-founders who started Apple Computer Company on April 1, 1976.",
      "iPhone: Apple's flagship smartphone line first introduced in 2007 that popularized multi-touch capacitive displays and mobile app ecosystems.",
      "Apple Silicon: Apple's custom ARM-based system-on-a-chip processor family including the M-series and A-series chips for high performance per watt.",
      "iOS: Apple's proprietary mobile operating system powering iPhone devices with tightly integrated hardware security and App Store distribution.",
      "macOS: Apple's Unix-based desktop operating system built for Mac computers featuring Finder, Spotlight, and deep Continuity integration.",
      "Swift: Apple's modern, type-safe compiled programming language introduced in 2014 to build fast apps across iOS, macOS, watchOS, and visionOS.",
      "Apple Fruit (Malus domestica): a crisp pome fruit rich in dietary fiber, vitamin C, and antioxidants grown widely in temperate climates worldwide.",
      "What makes Apple Silicon chips notable? They integrate CPU, GPU, Neural Engine, and unified memory onto a single power-efficient chip.",
      "Which city serves as the global headquarters of Apple Inc.? Cupertino, California, home to the circular Apple Park campus.",
    ].join("\n"),
  },
  java: {
    title: "Java Programming",
    relatedTopics: ["OOP Concepts", "Collections Framework", "Multithreading", "JVM & Memory", "Spring Boot", "Exception Handling"],
    text: [
      "Java: an object-oriented, class-based programming language designed to have minimal implementation dependencies under Write Once, Run Anywhere.",
      "JVM (Java Virtual Machine): the runtime engine that executes compiled Java bytecode on any platform with a compatible virtual machine.",
      "Bytecode: platform-independent intermediate code stored in .class files produced by the javac compiler.",
      "Encapsulation: bundling data fields and methods inside a class while restricting direct external access using private access modifiers.",
      "Polymorphism: allowing one interface or method name to execute different behaviors through compile-time overloading or runtime overriding.",
      "Inheritance: enabling a subclass to acquire fields and methods from a parent superclass via the extends keyword.",
      "Garbage Collection: automatic JVM memory management that reclaims heap space occupied by unreachable objects.",
      "Interface: a behavioral contract in Java defining abstract methods that multiple unrelated classes can implement.",
      "Why is Java platform independent? Java compiles source code into bytecode which runs on any OS that has a Java Virtual Machine.",
      "What is the difference between JDK, JRE, and JVM? JDK includes development tools, JRE provides runtime libraries, and JVM executes bytecode.",
    ].join("\n"),
  },
  javascript: {
    title: "JavaScript",
    relatedTopics: ["ES6+ Features", "Async & Promises", "DOM Manipulation", "React & Next.js", "Node.js Backend", "TypeScript"],
    text: [
      "JavaScript: a high-level, multi-paradigm scripting language that powers interactive web pages and server-side Node.js applications.",
      "Event Loop: JavaScript's concurrency mechanism that processes asynchronous callbacks from the task and microtask queues on a single call stack.",
      "Closure: a function bundled together with references to its lexical surrounding scope even after the outer function has returned.",
      "Promise: a JavaScript object representing the eventual completion or failure of an asynchronous operation.",
      "Hoisting: JavaScript's behavior of registering function and variable declarations in memory before code execution begins.",
      "DOM (Document Object Model): the tree-structured browser API allowing JavaScript to dynamically inspect and update HTML and CSS.",
      "Strict Equality (===): the JavaScript operator that compares both value and data type without performing implicit type coercion.",
      "JSON (JavaScript Object Notation): a lightweight text format for storing and exchanging structured data across APIs.",
    ].join("\n"),
  },
};

function findBuiltinMatch(topic) {
  const lower = String(topic || "").trim().toLowerCase();
  for (const [key, pack] of Object.entries(BUILTIN_TOPICS)) {
    if (lower === key || lower.includes(key)) {
      return pack;
    }
  }
  return null;
}

function titleCase(str) {
  return String(str || "")
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

/** Synthesize structured topic-specific quiz questions when no Wikipedia or builtin match exists */
function buildFallbackTopicQuiz(topic, questionCount, timeLimit, difficulty) {
  const cleanTopic = titleCase(topic);
  const level = ["easy", "medium", "tough"].includes(difficulty) ? difficulty : "medium";

  const bank = [
    {
      prompt:
        level === "tough"
          ? `When evaluating core principles of ${cleanTopic}, which approach ensures the highest accuracy and reliability?`
          : `What is the best first step when learning or applying ${cleanTopic}?`,
      options: [
        `Mastering the foundational concepts and core terminology of ${cleanTopic}`,
        `Skipping fundamentals and memorizing random edge cases only`,
        `Avoiding practical examples or real-world verification`,
        `Relying solely on outdated assumptions without testing`,
      ],
      correctIndex: 0,
      explanation: `Building a strong foundation in ${cleanTopic} makes advanced problem-solving much easier and more reliable.`,
    },
    {
      prompt:
        level === "easy"
          ? `Why is hands-on practice important in ${cleanTopic}?`
          : `Which strategy most effectively strengthens real-world proficiency in ${cleanTopic}?`,
      options: [
        `Reading titles once without solving practical problems`,
        `Applying ${cleanTopic} concepts to real scenarios and reviewing feedback`,
        `Ignoring errors whenever unexpected outcomes appear`,
        `Avoiding collaboration or structured revision`,
      ],
      correctIndex: 1,
      explanation: `Active application and reviewing mistakes directly builds lasting mastery in ${cleanTopic}.`,
    },
    {
      prompt: `Which habit helps avoid common mistakes while working with ${cleanTopic}?`,
      options: [
        `Guessing outputs without checking assumptions`,
        `Skipping documentation and core rules completely`,
        `Verifying each step systematically against ${cleanTopic} best practices`,
        `Changing multiple variables simultaneously without tracking results`,
      ],
      correctIndex: 2,
      explanation: `Systematic verification against established ${cleanTopic} principles prevents avoidable errors.`,
    },
    {
      prompt: `How can teams measure real progress and quality in ${cleanTopic}?`,
      options: [
        `By avoiding measurable milestones or reviews`,
        `By focusing only on speed while ignoring accuracy`,
        `By repeating the same unverified workflow indefinitely`,
        `By tracking accuracy, clarity, and repeatable outcomes in ${cleanTopic}`,
      ],
      correctIndex: 3,
      explanation: `Clear, measurable outcomes confirm genuine understanding and execution quality in ${cleanTopic}.`,
    },
    {
      prompt: `When explaining ${cleanTopic} to others, what makes an explanation most effective?`,
      options: [
        `Connecting core ${cleanTopic} principles to clear, concrete examples`,
        `Using dense jargon without defining key terms`,
        `Leaving out how the concepts connect in practice`,
        `Presenting conclusions without supporting reasoning`,
      ],
      correctIndex: 0,
      explanation: `Concrete examples bridge theory and practice, making ${cleanTopic} easy to understand and remember.`,
    },
    {
      prompt: `Which review method is most useful before an assessment on ${cleanTopic}?`,
      options: [
        `Only skimming headings the night before`,
        `Self-testing with active recall questions across ${cleanTopic} sub-topics`,
        `Ignoring challenging sub-topics to save time`,
        `Copying notes verbatim without checking comprehension`,
      ],
      correctIndex: 1,
      explanation: `Active recall across sub-topics exposes weak areas early and strengthens long-term retention.`,
    },
  ];

  return bank.slice(0, Math.min(questionCount, bank.length)).map((item, idx) => ({
    id: `topic_q_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    prompt: item.prompt,
    timer: timeLimit,
    difficulty: level,
    imageUrl: "",
    imageName: "",
    options: item.options,
    correctIndex: item.correctIndex,
    explanation: item.explanation,
    whyWrong: `Review the core principles of ${cleanTopic} to see why this option is best.`,
  }));
}

/**
 * Generate real Quiz questions for ANY topic entered by the user,
 * tailored to Easy / Medium / Tough difficulty and requested question count.
 */
export async function generateQuizByTopic({
  topic,
  questionCount = 5,
  timeLimit = 30,
  difficulty = "medium",
}) {
  const cleanTopic = String(topic || "").trim();
  const safeCount = Math.max(1, Math.min(20, Number(questionCount) || 5));
  const safeTimer = Number(timeLimit) || 30;
  const level = ["easy", "medium", "tough"].includes(difficulty) ? difficulty : "medium";

  // 1. Try live knowledge retrieval via Quizo Backend (Wikipedia API)
  const knowledge = await sessionApi.fetchTopicKnowledge(cleanTopic);
  const builtin = findBuiltinMatch(cleanTopic);

  let sourceText = "";
  let suggestedTitle = titleCase(cleanTopic);
  let images = [];

  if (knowledge?.found && knowledge.text) {
    sourceText = knowledge.text;
    suggestedTitle = titleCase(cleanTopic);
    if (knowledge.imageUrl) {
      images = [{ dataUrl: knowledge.imageUrl, page: 1, name: `${suggestedTitle} illustration` }];
    }
  } else if (builtin) {
    sourceText = builtin.text;
    suggestedTitle = builtin.title;
  }

  let questions = [];
  if (sourceText) {
    const res = generateQuestionsFromSource({
      sourceType: "text",
      fileName: suggestedTitle,
      text: sourceText,
      sections: [{ page: 1, text: sourceText, images }],
      images,
      questionCount: safeCount,
      timeLimit: safeTimer,
      difficulty: level,
    });
    questions = res.questions || [];
  }

  // If fewer questions were extracted than requested, top up cleanly with structured topic questions
  if (questions.length < safeCount) {
    const existingPrompts = new Set(questions.map((q) => q.prompt.toLowerCase()));
    const extras = buildFallbackTopicQuiz(cleanTopic, safeCount, safeTimer, level).filter(
      (q) => !existingPrompts.has(q.prompt.toLowerCase())
    );
    questions = [...questions, ...extras].slice(0, safeCount);
  }

  return {
    suggestedTitle,
    source: knowledge?.found ? "live" : builtin ? "builtin" : "smart",
    questions,
  };
}

/**
 * Generate engaging, distinct Live Poll prompts & audience options for ANY topic!
 */
export async function generatePollByTopic({
  topic,
  questionCount = 3,
  timeLimit = 30,
}) {
  const cleanTopic = titleCase(topic);
  const safeCount = Math.max(1, Math.min(10, Number(questionCount) || 3));
  const safeTimer = Number(timeLimit) || 30;

  const knowledge = await sessionApi.fetchTopicKnowledge(cleanTopic);
  const builtin = findBuiltinMatch(cleanTopic);

  const subTopics = (
    (knowledge?.relatedTopics?.length >= 3 ? knowledge.relatedTopics : null) ||
    builtin?.relatedTopics || [
      `Core Fundamentals of ${cleanTopic}`,
      `Hands-on Projects & Demos`,
      `Real-World Case Studies`,
      `Tips, Tools & Best Practices`,
    ]
  ).slice(0, 4);

  const pollTemplates = [
    {
      prompt: `Which area of ${cleanTopic} are you most interested in exploring next?`,
      options:
        subTopics.length >= 3
          ? subTopics.slice(0, 4)
          : [
              `Basics & Core Concepts`,
              `Practical Examples`,
              `Advanced Deep Dive`,
              `Q&A & Problem Solving`,
            ],
    },
    {
      prompt: `What is your current experience level with ${cleanTopic}?`,
      options: [
        "Brand new — just getting started",
        "Beginner — know the basics",
        "Intermediate — use it regularly",
        "Advanced — ready for deep challenges",
      ],
    },
    {
      prompt: `What is your biggest goal with ${cleanTopic} right now?`,
      options: [
        "Ace upcoming exams or interviews",
        "Build a real-world project",
        "Understand core concepts clearly",
        "Explore something new out of curiosity",
      ],
    },
    {
      prompt: `Which format helps you learn ${cleanTopic} fastest?`,
      options: [
        "Interactive quizzes & live practice",
        "Step-by-step hands-on examples",
        "Visual diagrams & short summaries",
        "Group discussions & peer challenges",
      ],
    },
    {
      prompt: `How challenging do you find ${cleanTopic} overall?`,
      options: [
        "Easy & intuitive so far",
        "Manageable with regular practice",
        "Tricky in a few key areas",
        "Challenging — need more guided walkthroughs",
      ],
    },
    {
      prompt: `How should we wrap up today's ${cleanTopic} session?`,
      options: [
        "Quick rapid-fire quiz battle",
        "Open Q&A on tricky concepts",
        "Walkthrough of real examples",
        "Summary cheat-sheet & resources",
      ],
    },
  ];

  const questions = pollTemplates.slice(0, safeCount).map((tpl, idx) => ({
    id: `topic_poll_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    prompt: tpl.prompt,
    timer: safeTimer,
    imageUrl: "",
    imageName: "",
    options: tpl.options,
    correctIndex: 0,
  }));

  return {
    suggestedTitle: `${cleanTopic} Live Poll`,
    questions,
  };
}
