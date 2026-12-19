/**
 * Topic lesson mode for text chat: the same plan and state machine as the voice tutor
 * (lib/topic-lesson.ts, written style), driven from the chat page.
 *
 * "start topic 4" / "next topic" / "Explain <topic title>" opens a lesson; while it runs,
 * a message is an answer to grade, a command (hint, example, skip, pause), or a side
 * question that the normal chat answers before the lesson question is asked again.
 */
import type { RelatedTextbookImage } from "@/components/assistant-message-content";
import {
  advance,
  afterAskFirst,
  afterCheck,
  afterExam,
  afterExplainBack,
  afterHook,
  openLead,
  bare,
  currentCheck,
  examQuestions,
  exampleFor,
  finish,
  hintFor,
  hookAgain,
  isDontKnow,
  isTopicRequest,
  lessonCard,
  currentInteractive,
  currentScene,
  jumpToStep,
  lessonCommand,
  lessonContextForChat,
  lessonIntro,
  lessonOpening,
  listStepsOutcome,
  looksLikeSideQuestion,
  parseJumpStep,
  repeatStep,
  resumePrompt,
  startLesson,
  stepFigures,
  stepSpeech,
  testAnswers,
  testRecallRequest,
  topicPick,
  type LessonCard,
  type LessonInteractive,
  type LessonSceneData,
  type LessonOutcome,
  type LessonState,
  type TopicLessonPayload,
} from "@/lib/topic-lesson";

export type TextLesson = LessonState & { paused?: boolean; path?: "quick" | "full" };

export type LessonScope = {
  board: string;
  classLevel: string;
  subject: string;
  chapterIds: string[];
  chapterNames: string[];
};

export type TextLessonResult =
  /** The lesson answers this message itself. */
  | {
      kind: "reply";
      text: string;
      images: RelatedTextbookImage[];
      lesson: TextLesson | null;
      card: LessonCard | null;
      interactive?: LessonInteractive;
      scene?: LessonSceneData;
    }
  /** A side question: answer it with the normal chat, then add `text`. */
  | { kind: "resume"; text: string; lessonContext: string; card: LessonCard };

function scopeBody(scope: LessonScope) {
  return {
    board: scope.board,
    class_level: scope.classLevel,
    subject_name: scope.subject,
    chapter_ids: scope.chapterIds,
    chapter: scope.chapterNames[0] || "",
    chapter_names: scope.chapterNames,
  };
}

/** POST JSON and read JSON; null on any failure. Tests pass their own. */
export type PostJson = <T>(path: string, body: unknown, signal?: AbortSignal) => Promise<T | null>;

// The API client is loaded on first use, so this file also runs outside the Vite app (tests).
const postJson: PostJson = async <T,>(path: string, body: unknown, signal?: AbortSignal): Promise<T | null> => {
  try {
    const { authFetch } = await import("@/api");
    const res = await authFetch(path, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
};

async function fetchLesson(
  post: PostJson,
  scope: LessonScope,
  args: { topicRef?: string; topicIndex?: number; currentIndex?: number; resolveOnly?: boolean; matchContent?: boolean },
  signal?: AbortSignal,
): Promise<TopicLessonPayload | null> {
  const body = await post<TopicLessonPayload>(
    "/auth/topic-lesson",
    {
      ...scopeBody(scope),
      topic_ref: args.topicRef || "",
      topic_index: args.topicIndex ?? null,
      current_index: args.currentIndex ?? null,
      resolve_only: !!args.resolveOnly,
      match_content: !!args.matchContent,
    },
    signal,
  );
  return body?.found ? body : null;
}

async function gradeCheck(post: PostJson, question: string, expected: string, answer: string, signal?: AbortSignal) {
  const r = await post<{ grade?: string }>("/auth/topic-lesson/grade", { question, expected, answer }, signal);
  return r?.grade || "UNCERTAIN";
}

async function gradePoints(post: PostJson, question: string, points: string[], answer: string, signal?: AbortSignal) {
  if (!points.length) return { covered: [] as number[], missed: [] as string[] };
  const r = await post<{ covered?: number[] }>("/auth/topic-lesson/grade", { question, points, answer }, signal);
  const covered = Array.isArray(r?.covered) ? r!.covered : [];
  return { covered, missed: points.filter((_, i) => !covered.includes(i)) };
}

function reply(out: LessonOutcome, lead = ""): TextLessonResult {
  const state = out.state as TextLesson | null;
  const images = out.showFigures && state?.phase === "check" ? (stepFigures(state) as RelatedTextbookImage[]) : [];
  const scene = state && out.showFigures ? currentScene(state) : undefined;
  // A checked step picture replaces the catalog lab for that step.
  const interactive = state && out.showFigures && !scene ? currentInteractive(state) : undefined;
  return {
    kind: "reply",
    text: lead ? `${lead}\n\n${out.say}` : out.say,
    images,
    lesson: state,
    card: state ? lessonCard(state) : null,
    interactive,
    scene,
  };
}

function resumeFrom(lesson: TextLesson): TextLessonResult {
  return {
    kind: "resume",
    text: resumePrompt(lesson),
    lessonContext: lessonContextForChat(lesson),
    card: lessonCard(lesson, { sideQuestion: true }),
  };
}

/** The student's Normal reply / Topic lesson toggle. Unset = guess from the wording. */
export type TutorReplyMode = "normal" | "lesson";

/**
 * "list the topics" / "what topics are in this chapter" / "which topics are left": the chat
 * answers these with the chapter's topic list. Mirrors _TOPICS_LIST_RE / _TOPICS_LEFT_RE in the
 * backend (topic_progress.py); lesson mode must not read them as a question about one topic.
 */
const TOPICS_LIST_RE = new RegExp(
  [
    String.raw`\b(?:list|name|give|show|tell|display|mention|enumerate|write)\s+(?:out\s+|down\s+)?(?:me\s+)?(?:out\s+)?(?:all\s+)?(?:of\s+)?(?:the\s+|this\s+chapter'?s?\s+|chapter\s+)?(?:main\s+|important\s+|key\s+)?(?:topics?|sub-?\s?topics?)\b`,
    String.raw`\bwhat\s+topics?\s+(?:are\s+)?(?:present|covered|there|included|in|left|remaining)\b`,
    String.raw`\btopics?\s+(?:in|of|from|covered\s+in)\s+(?:(?:this|the|current)\s+)?chapter\b`,
    String.raw`\b(?:topics?|sub-?topics?)\s+list\b|\blist\s+of\s+(?:all\s+)?(?:the\s+)?(?:topics?|sub-?topics?)\b`,
    String.raw`^\s*(?:all\s+)?(?:the\s+)?(?:topics?|sub-?topics?)\s*\??\s*$`,
    String.raw`\bwhich\s+topics?\s+(?:are\s+)?(?:there|in|covered|left|remaining)\b`,
    String.raw`\btable\s+of\s+contents\b|\bchapter\s+contents?\b`,
    String.raw`\bwhat\s+(?:is|are)\s+(?:the\s+)?(?:main\s+)?topics?\b`,
    String.raw`\btopics?\s+(?:are\s+)?(?:left|remaining)\b|\bremaining\s+topics?\b|\bhow\s+many\s+topics?\b`,
  ].join("|"),
  "i",
);

export function isTopicsListRequest(message: string): boolean {
  return TOPICS_LIST_RE.test((message || "").trim());
}

/** Asked when lesson mode cannot tell which topic a message is about; "3" then picks topic 3. */
export const WHICH_TOPIC_PROMPT =
  "I couldn't match that to a topic in this chapter. Which topic should we start with? Say a topic number (like **topic 1**) or its name.";

/** Shown when the topic is known but its step-by-step plan could not be prepared. */
export function lessonUnavailable(topicIndex: number, topicTitle: string): string {
  return (
    `I couldn't prepare the step-by-step lesson for topic ${topicIndex + 1}, **${topicTitle}**, right now. ` +
    `Please try again in a few minutes by saying **start topic ${topicIndex + 1}**.`
  );
}

/** The lesson paused by switching to Normal reply, picked up again on switching back. */
export function resumeAfterToggle(lesson: TextLesson): TextLessonResult {
  const resumed: TextLesson = { ...lesson, paused: false };
  const say = resumed.phase === "check" ? stepSpeech(resumed) : resumePrompt(resumed);
  return reply({ state: resumed, say, showFigures: true }, `Let's continue topic ${resumed.topicIndex + 1}.`);
}

/**
 * One chat message. null = not a lesson turn (answer it normally).
 * `mode` "normal" never teaches a lesson; "lesson" teaches the topic any question is about.
 * `onPreparing` fires before the plan is built the first time (~10 s).
 */
export async function textLessonTurn(
  message: string,
  lesson: TextLesson | null | undefined,
  scope: LessonScope,
  opts: {
    signal?: AbortSignal;
    onPreparing?: (title: string) => void;
    post?: PostJson;
    lastTutorText?: string;
    mode?: TutorReplyMode;
  } = {},
): Promise<TextLessonResult | null> {
  const { signal } = opts;
  if (opts.mode === "normal") return null;
  const post = opts.post ?? postJson;
  const active = !!lesson && !lesson.paused && lesson.phase !== "done";
  // "3" right after "Which topic would you like to learn first?" picks topic 3.
  if (!active) message = topicPick(message, opts.lastTutorText || "") ?? message;

  const open = async (resolved: TopicLessonPayload): Promise<TextLessonResult | null> => {
    if (lesson && lesson.topicIndex === resolved.topic_index && lesson.phase !== "done") return resumeAfterToggle(lesson);
    opts.onPreparing?.(resolved.topic_title);
    const full = await fetchLesson(post, scope, { topicIndex: resolved.topic_index }, signal);
    const state = full ? startLesson(full, "text") : null;
    // The topic was found but its plan could not be built (usually the AI is out of quota):
    // say so, instead of handing the message to normal chat as if it were a question.
    if (!state) {
      return {
        kind: "reply",
        text: lessonUnavailable(resolved.topic_index, resolved.topic_title),
        images: [],
        lesson: lesson ?? null,
        card: null,
      };
    }
    // Next topic's plan is built now, so "next topic" opens at once.
    if (state.topicIndex + 1 < state.totalTopics) void fetchLesson(post, scope, { topicIndex: state.topicIndex + 1 });
    return reply(
      { state, say: lessonIntro(state), showFigures: true },
      `### ${lessonOpening(state.topicIndex, state.topicTitle)}`,
    );
  };

  if (isTopicRequest(message)) {
    const resolved = await fetchLesson(
      post,
      scope,
      { topicRef: message, currentIndex: lesson?.topicIndex, resolveOnly: true },
      signal,
    );
    if (resolved) return open(resolved);
  }
  // Topic just finished: "answers of the 3 questions" / "first question" mean the practice test.
  if (lesson && !lesson.paused && lesson.phase === "done") {
    const which = testRecallRequest(message);
    if (which !== null) return reply(testAnswers(lesson, which));
  }
  // "list the topics" with no lesson running: the chat lists the chapter's topics.
  if (!active && isTopicsListRequest(message)) return null;
  // Lesson mode with no lesson running: the question opens the topic that teaches it.
  if (opts.mode === "lesson" && !active) {
    const resolved = await fetchLesson(
      post,
      scope,
      { topicRef: message, currentIndex: lesson?.topicIndex, resolveOnly: true, matchContent: true },
      signal,
    );
    if (resolved) return open(resolved);
    return { kind: "reply", text: WHICH_TOPIC_PROMPT, images: [], lesson: lesson ?? null, card: null };
  }
  if (!active || !lesson) return null;

  const cmd = lessonCommand(message);
  if (cmd === "stop") {
    const paused: TextLesson = { ...lesson, paused: true };
    return {
      kind: "reply",
      text: `Okay, we'll pause here. You were on step ${lesson.step + 1} of topic ${lesson.topicIndex + 1}. Type **continue topic ${lesson.topicIndex + 1}** whenever you want to carry on.`,
      images: [],
      lesson: paused,
      card: null,
    };
  }
  if (cmd === "list_steps" || cmd === "roadmap") return reply(listStepsOutcome(lesson));
  if (cmd === "jump") {
    const idx = parseJumpStep(message);
    if (idx != null) return reply(jumpToStep(lesson, idx));
  }

  let out: LessonOutcome | null = null;
  switch (lesson.phase) {
    case "hook":
      if (cmd === "next") out = afterHook(lesson, "Okay, let's start.");
      else if (cmd === "repeat") out = hookAgain(lesson);
      else if (isDontKnow(message)) out = afterHook(lesson, "No problem, let's find out together.");
      else if (looksLikeSideQuestion(message)) return resumeFrom(lesson);
      else out = afterHook(lesson, openLead(message));
      break;
    case "check": {
      // ask_first think-first: any answer (or skip) reveals the teach block — do not grade yet.
      if (lesson.askFirstPending) {
        if (cmd === "next") out = afterAskFirst(lesson, "Okay, let's find out.");
        else if (cmd === "repeat" || cmd === "example" || cmd === "hint") out = afterAskFirst(lesson, "Okay, here is the idea.");
        else if (isDontKnow(message)) out = afterAskFirst(lesson, "No problem, let's find out together.");
        else if (looksLikeSideQuestion(message)) return resumeFrom(lesson);
        else out = afterAskFirst(lesson, openLead(message));
        break;
      }
      const check = currentCheck(lesson);
      if (!check) break;
      if (cmd === "next") out = advance(lesson, `Okay. The answer is: ${bare(check.expected)}.`);
      else if (cmd === "repeat") out = repeatStep(lesson);
      else if (cmd === "example") out = exampleFor(lesson);
      else if (cmd === "hint") out = hintFor(lesson);
      else if (isDontKnow(message)) out = afterCheck(lesson, "INCORRECT");
      else if (looksLikeSideQuestion(message)) return resumeFrom(lesson);
      else {
        const grade = await gradeCheck(post, check.question, check.expected, message, signal);
        if (grade === "NOT_AN_ANSWER") return resumeFrom(lesson);
        out = afterCheck(
          lesson,
          grade === "CORRECT" || grade === "INCORRECT" ? grade : "PARTIALLY_CORRECT",
          message,
        );
      }
      break;
    }
    case "explain_back": {
      const pts = lesson.plan.explain_back.points;
      if (cmd === "next" || isDontKnow(message)) out = afterExplainBack(lesson, pts, 0);
      else if (cmd === "repeat") out = repeatStep(lesson);
      else if (looksLikeSideQuestion(message)) return resumeFrom(lesson);
      else {
        const g = await gradePoints(post, lesson.plan.explain_back.prompt, pts, message, signal);
        out = afterExplainBack(lesson, g.missed, g.covered.length);
      }
      break;
    }
    case "exam": {
      const q = examQuestions(lesson)[lesson.exam];
      if (!q) out = finish(lesson);
      else if (cmd === "next" || isDontKnow(message)) out = afterExam(lesson, q.answer_points, 0, { reveal: true });
      else if (cmd === "repeat") out = repeatStep(lesson);
      else if (looksLikeSideQuestion(message)) return resumeFrom(lesson);
      else {
        const g = await gradePoints(post, q.question, q.answer_points, message, signal);
        out = afterExam(lesson, g.missed, g.covered.length);
      }
      break;
    }
  }
  if (!out) return null;
  if (out.completed && out.state) {
    void post("/auth/topic-lesson/complete", { ...scopeBody(scope), topic_index: out.state.topicIndex });
  }
  return reply(out);
}
