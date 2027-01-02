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
  activeCheck,
  afterAskFirst,
  afterAskFirstCorrect,
  afterCheck,
  afterExam,
  afterExplainBack,
  afterHook,
  openLead,
  stuckLead,
  bare,
  currentCheck,
  examQuestions,
  exampleFor,
  finish,
  hintFor,
  hookAgain,
  isDontKnow,
  isStepRequest,
  isTopicRequest,
  isChapterSummaryRequest,
  isSmallTalk,
  isLessonSmallTalk,
  isExplicitTopicRequest,
  studentWords,
  stepChoice,
  readyAgain,
  moreExamplesAsk,
  wantsNewExamples,
  lessonCard,
  currentInteractive,
  currentScene,
  jumpToStep,
  lessonCommand,
  lessonContextForChat,
  listStepsOutcome,
  endsWithQuestion,
  looksLikeSideQuestion,
  parseJumpStep,
  partAsked,
  goToPart,
  repeatStep,
  resumePrompt,
  askAgain,
  isEmptyReply,
  answeredEarlier,
  offersAnswer,
  openingOutcome,
  resumeAtPlace,
  startsOver,
  wantsToContinue,
  type LessonPlace,
  withSaid,
  yesNoFirst,
  startLesson,
  stepFigures,
  taughtText,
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
  markWeak,
  mainAnswered,
  type TeachAgain,
} from "@/lib/topic-lesson";
import { LESSON_GRACE_MS, type LessonBuildHandle } from "@/lib/lesson-build";

/** "yes", "okay", "no" — a reply to the think-first prompt that is not an attempt at it. */
function isBareAck(text: string): boolean {
  return /^(?:yes+|yeah|yep|yup|ya|sure|okay|ok|alright|fine|no+|nope|nah|hmm+|um+)[\s.,!?]*(?:(?:go on|continue|please|sure)[\s.,!?]*)?$/i.test((text || "").trim());
}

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
  /** The normal chat answers `ask`; an open lesson is paused, so the next message is not marked as its answer. */
  | { kind: "chat"; ask: string; lesson?: TextLesson }
  /** A side question: answer it with the normal chat, then add `text`. */
  | { kind: "resume"; text: string; lessonContext: string; card: LessonCard; /** Lesson picked up again to answer this. */ lesson?: TextLesson; /** Sent to the chat instead of the message ("1 more plz" does not say of what). */ ask?: string };

export function scopeBody(scope: LessonScope) {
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
export const postJson: PostJson = async <T,>(path: string, body: unknown, signal?: AbortSignal): Promise<T | null> => {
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

/** Parts gone through. A topic with parts jumped over is not finished yet. */
const partsBody = (out: LessonOutcome) => {
  const total = out.state?.plan.parts?.length ?? 0;
  return total ? { parts: out.parts || [], finished: (out.parts || []).length === total } : {};
};

async function fetchLesson(
  post: PostJson,
  scope: LessonScope,
  args: { topicRef?: string; topicIndex?: number; currentIndex?: number; resolveOnly?: boolean },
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
    },
    signal,
  );
  return body?.found ? body : null;
}

async function gradeCheck(post: PostJson, question: string, expected: string, answer: string, lesson: string, signal?: AbortSignal) {
  const r = await post<{ grade?: string; why?: string }>("/auth/topic-lesson/grade", { question, expected, answer, lesson }, signal);
  return { grade: r?.grade || "UNCERTAIN", why: r?.why || "" };
}

/** A second wrong answer: the idea taught another way with a new question. Null = give the answer instead. */
async function teachAgain(post: PostJson, scope: LessonScope, s: LessonState, answer: string, signal?: AbortSignal): Promise<TeachAgain | null> {
  if (s.attempts !== 1 || mainAnswered(s, answer)) return null;
  const check = activeCheck(s);
  const r = await post<Partial<TeachAgain>>(
    "/auth/topic-lesson/again",
    { question: check.question, expected: check.answer, answer, lesson: taughtText(s), class_level: scope.classLevel },
    signal,
  );
  return r?.explain && r.question && r.answer ? { explain: r.explain, question: r.question, answer: r.answer } : null;
}

async function gradePoints(post: PostJson, question: string, points: string[], answer: string, signal?: AbortSignal) {
  if (!points.length) return { covered: [] as number[], missed: [] as string[], notAnswer: false };
  const r = await post<{ covered?: number[]; not_answer?: boolean }>("/auth/topic-lesson/grade", { question, points, answer }, signal);
  const covered = Array.isArray(r?.covered) ? r!.covered : [];
  return {
    covered,
    missed: points.filter((_, i) => !covered.includes(i)),
    // A right point always counts; otherwise a question or remark must not cost a try or marks.
    notAnswer: !covered.length && (!!r?.not_answer || endsWithQuestion(answer)),
  };
}

function reply(out: LessonOutcome, lead = ""): TextLessonResult {
  const state = out.state as TextLesson | null;
  const images = out.showFigures && state?.phase === "check" ? (stepFigures(state) as RelatedTextbookImage[]) : [];
  const scene = state && out.showFigures ? currentScene(state) : undefined;
  // A checked step picture replaces the catalog lab for that step.
  const interactive = state && out.showFigures && !scene ? currentInteractive(state) : undefined;
  return {
    kind: "reply",
    // One newline after a heading: the chat hides a heading that stands alone before a blank line.
    text: lead ? `${lead}${lead.startsWith("#") ? "\n" : "\n\n"}${out.say}` : out.say,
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

/** New examples of this step from the chat, then the lesson's open question again. */
function moreExamples(lesson: TextLesson, message: string): TextLessonResult {
  return {
    kind: "resume",
    text: resumePrompt(lesson),
    lessonContext: lessonContextForChat(lesson),
    card: lessonCard(lesson),
    ask: moreExamplesAsk(lesson, message),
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
    String.raw`\b(?:list|name|give|show|tell|display|mention|enumerate|write)\s+(?:out\s+|down\s+)?(?:me\s+)?(?:out\s+)?(?:all\s+)?(?:of\s+)?(?:the\s+|this\s+chapter'?s?\s+|chapter\s+)?(?:main\s+|important\s+|key\s+)?(?:topics?|sub-?\s?topics?)\b(?!\s*(?:no\.?|number)?\s*(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b))`,
    String.raw`\bwhat\s+topics?\s+(?:are\s+)?(?:present|covered|there|included|in|left|remaining)\b`,
    String.raw`\btopics?\s+(?:in|of|from|covered\s+in)\s+(?:(?:this|the|current)\s+)?chapter\b`,
    String.raw`\b(?:topics?|sub-?topics?)\s+list\b|\blist\s+of\s+(?:all\s+)?(?:the\s+)?(?:topics?|sub-?topics?)\b`,
    String.raw`^\s*(?:all\s+)?(?:the\s+)?(?:topics?|sub-?topics?)\s*\??\s*$`,
    String.raw`\bwhich\s+topics?\s+(?:are\s+)?(?:there|in|covered|left|remaining)\b`,
    String.raw`\btable\s+of\s+contents\b|\bchapter\s+contents?\b`,
    String.raw`\bwhat\s+(?:is|are)\s+(?:the\s+)?(?:main\s+)?topics?\b(?!\s+of\s+(?:the|this)\s+(?!chapter))`,
    String.raw`\bwhat\s+all\s+(?:the\s+)?topics?\b|\bwhat\s+topics?\s+(?:do|does|will|can)\b`,
    String.raw`\b(?:say|read)\s+(?:out\s+)?(?:me\s+)?(?:all\s+)?(?:the\s+)?topics\b|^\s*(?:all\s+)?(?:the\s+)?topics?\s+please\b`,
    String.raw`\btopics?\s+(?:are\s+)?(?:left|remaining)\b|\bremaining\s+topics?\b|\bhow\s+many\s+topics?\b`,
  ].join("|"),
  "i",
);

export function isTopicsListRequest(message: string): boolean {
  return TOPICS_LIST_RE.test(studentWords(message).trim());
}

/** Asked when the topic named is not in this chapter ("start topic 50"); "3" then picks topic 3. */
export const WHICH_TOPIC_PROMPT =
  "I couldn't match that to a topic in this chapter. Which topic should we start with? Say a topic number (like **topic 1**) or its name.";

/** "give me one question", "ask me a sum": practice from the chat, whose answer comes in the next message. */
function wantsPractice(message: string): boolean {
  return /^(?:(?:please|can you|could you|ok|okay|now)\s+)*(?:give|ask|send|show)\s+(?:me\s+|us\s+)?(?:\w+\s+){0,3}(?:questions?|problems?|sums?|quiz|test|practice|homework)\b/i.test(
    studentWords(message).trim(),
  );
}

/** A sum to work out ("one angle is 70 find others") typed where the lesson only asked for a thought. */
function asksForSum(message: string): boolean {
  return /\d/.test(message) && /\b(?:find|solve|calculate|how (?:many|much))\b/i.test(message);
}

/** The lesson paused by switching to Normal reply, picked up again on switching back. */
export function resumeAfterToggle(lesson: TextLesson): TextLessonResult {
  const resumed: TextLesson = { ...lesson, paused: false };
  const say = resumed.phase === "check" ? stepSpeech(resumed) : resumePrompt(resumed);
  return reply({ state: resumed, say, showFigures: true }, `Let's continue topic ${resumed.topicIndex + 1}.`);
}

/**
 * One chat message. null = not a lesson turn (answer it normally).
 * `mode` "normal" never teaches a lesson; "lesson" opens one when the student asks for a topic. A question is just answered.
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
    /** Build a lesson in the background (lib/lesson-build.ts). Unset: wait for it here. */
    startBuild?: (topicIndex: number, topicTitle: string) => LessonBuildHandle;
    /** Lesson the student is waiting for now. */
    waiting?: LessonBuildHandle | null;
    /** The lesson the background build finished: it starts by itself, and is not fetched again. */
    lessonReady?: TopicLessonPayload;
    /** Where the student stopped in this chapter, by voice or typing (lib/lesson-place.ts). */
    place?: LessonPlace | null;
  } = {},
): Promise<TextLessonResult | null> {
  const { signal } = opts;
  if (opts.mode === "normal") return null;
  const post = opts.post ?? postJson;
  const active = !!lesson && !lesson.paused && lesson.phase !== "done";
  // "3" right after "Which topic would you like to learn first?" picks topic 3.
  if (!active) message = topicPick(message, opts.lastTutorText || "") ?? message;

  // Back after ending a call or chat: "continue" means the lesson they were in.
  if (!active && opts.place && wantsToContinue(message)) message = `Continue topic ${opts.place.topicIndex + 1}`;
  const place = startsOver(message) ? null : opts.place;

  // A finished build just opens; only an unfinished one is waited for.
  const waiting = opts.lessonReady || opts.waiting?.card().status === "ready" ? null : opts.waiting;
  // A plain message; the lesson that was open (if any) stays where it is.
  const say = (text: string): TextLessonResult => ({ kind: "reply", text, images: [], lesson: lesson ?? null, card: null });
  const chat = (ask: string): TextLessonResult => ({
    kind: "chat",
    ask,
    lesson: active && lesson ? { ...lesson, paused: true } : undefined,
  });

  const open = async (resolved: TopicLessonPayload): Promise<TextLessonResult | null> => {
    if (lesson && lesson.topicIndex === resolved.topic_index && lesson.phase !== "done" && !startsOver(message)) {
      waiting?.stop();
      if (resolved.start_step != null && resolved.start_step < lesson.plan.steps.length) return reply(goToPart({ ...lesson, paused: false } as TextLesson, resolved.start_step));
      return resumeAfterToggle(lesson);
    }
    // No prepared lesson yet (still being written, or the AI is busy): the chat teaches the topic now.
    const teachNow = () => chat(`Teach me topic ${resolved.topic_index + 1}: ${resolved.topic_title}`);
    if (waiting && waiting.card().topicIndex === resolved.topic_index) return teachNow();
    opts.onPreparing?.(resolved.topic_title);
    const opening = `### ${opts.lessonReady ? "Your lesson is ready! Let's" : "Sure! Let's"} learn topic ${resolved.topic_index + 1}, ${resolved.topic_title.replace(/[?.!]+$/, "")}.`;
    let full: TopicLessonPayload | null;
    if (opts.lessonReady) {
      full = opts.lessonReady;
    } else if (opts.startBuild) {
      const build = opts.startBuild(resolved.topic_index, resolved.topic_title);
      let timer: ReturnType<typeof setTimeout> | undefined;
      full = await Promise.race([
        build.first,
        new Promise<null>((done) => {
          timer = setTimeout(() => done(null), LESSON_GRACE_MS);
          signal?.addEventListener("abort", () => done(null), { once: true });
        }),
      ]);
      clearTimeout(timer);
      if (signal?.aborted) {
        build.stop();
        return say(`Stopped. Type **start topic ${resolved.topic_index + 1}** when you want this lesson.`);
      }
      if (!full) return teachNow();
      build.stop();
    } else {
      full = await fetchLesson(post, scope, { topicIndex: resolved.topic_index }, signal);
    }
    const state = full ? startLesson(full, "text") : null;
    if (!state) return teachNow();
    // Next topic's plan is built now, so "next topic" opens at once.
    if (state.topicIndex + 1 < state.totalTopics) void fetchLesson(post, scope, { topicIndex: state.topicIndex + 1 });
    return reply(
      openingOutcome(state, place, resolved.start_step),
      opening,
    );
  };

  if (opts.lessonReady) return open(opts.lessonReady);
  // "list the topics" / "summarize this chapter": the chat answers about the whole chapter.
  if ((isTopicsListRequest(message) || isChapterSummaryRequest(message)) && !isExplicitTopicRequest(message))
    return active && lesson ? resumeFrom(lesson) : null;
  // "can you hear me?" / "how are you": the chat answers, and an open lesson question is asked again.
  if (active && lesson ? isLessonSmallTalk(lesson, message) : isSmallTalk(message)) return active && lesson ? resumeFrom(lesson) : null;
  // "Next step or more examples?" was asked: read the reply before anything else can claim it.
  const choice = active && lesson?.phase === "ready" ? stepChoice(message) : null;
  const part = active && lesson ? partAsked(lesson, message) : null;
  if (part != null) return reply(goToPart(lesson!, part));
  if (!choice && isTopicRequest(message) && !(active && isStepRequest(message))) {
    const resolved = await fetchLesson(
      post,
      scope,
      { topicRef: studentWords(message), currentIndex: lesson?.topicIndex, resolveOnly: true },
      signal,
    );
    if (resolved) return open(resolved);
  }
  // An answer, not a topic: checked by the chat, with the lesson they were in picked up again.
  if (!active && offersAnswer(message)) {
    if (!opts.place || waiting) return null;
    const saved = await fetchLesson(post, scope, { topicIndex: opts.place.topicIndex }, signal);
    const state = saved ? startLesson(saved, "text") : null;
    const at = state ? resumeAtPlace(state, opts.place) : null;
    if (!at) return null;
    const marked = answeredEarlier(at, message);
    return marked ? reply(marked) : { ...resumeFrom(at), lesson: at } as TextLessonResult;
  }
  // Topic just finished: "answers of the 3 questions" / "first question" mean the practice test.
  if (lesson && !lesson.paused && lesson.phase === "done") {
    const which = testRecallRequest(message);
    if (which !== null) return reply(testAnswers(lesson, which));
  }
  // No lesson running: a question is answered by the chat. Only a topic number this chapter lacks is asked about.
  if (opts.mode === "lesson" && !active) {
    if (waiting || !isExplicitTopicRequest(message)) return null;
    return { kind: "reply", text: WHICH_TOPIC_PROMPT, images: [], lesson: lesson ?? null, card: null };
  }
  if (!active || !lesson) return null;

  if (wantsPractice(message)) return chat(message);

  const cmd = lessonCommand(message);
  if (cmd === "stop" || choice === "stop") {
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

  // "summarize": the chat sums up the step, it is not an answer.
  if (cmd === "summary" && (lesson.phase === "check" || lesson.phase === "ready")) return resumeFrom(lesson);

  const earlier = answeredEarlier(lesson, message);
  if (earlier) return reply(earlier);

  let out: LessonOutcome | null = null;
  switch (lesson.phase) {
    case "hook":
      if (cmd === "next") out = afterHook(lesson, "Okay, let's start.");
      else if (cmd === "repeat") out = hookAgain(lesson);
      else if (isDontKnow(message)) out = afterHook(lesson, stuckLead(lesson));
      else if (looksLikeSideQuestion(message) || asksForSum(message)) return resumeFrom(lesson);
      else out = afterHook(lesson, openLead(message));
      break;
    case "check": {
      // ask_first think-first: a right answer is credited; anything else reveals the teach block.
      if (lesson.askFirstPending) {
        if (cmd === "next") out = afterAskFirst(lesson, "Okay, let's find out.");
        else if (cmd === "repeat" || cmd === "example" || cmd === "hint") out = afterAskFirst(lesson, "Okay, here is the idea.");
        else if (isDontKnow(message)) out = afterAskFirst(lesson, stuckLead(lesson));
        else if (looksLikeSideQuestion(message)) return resumeFrom(lesson);
        else {
          // The think-first question is the step's check: a right answer now counts.
          const ask = activeCheck(lesson);
          const grade =
            isBareAck(message) || !ask.answer ? null : (await gradeCheck(post, ask.question, ask.answer, message, taughtText(lesson), signal)).grade;
          out = grade === "CORRECT" ? afterAskFirstCorrect(lesson) : afterAskFirst(lesson, openLead(message));
        }
        break;
      }
      const check = currentCheck(lesson);
      if (!check) break;
      const half = yesNoFirst(lesson, message, check.question, check.expected);
      if (cmd === "next") out = advance(markWeak(lesson), `Okay. The answer is: ${bare(check.expected)}.`);
      else if (cmd === "repeat") out = repeatStep(lesson, message);
      else if (cmd === "example" && wantsNewExamples(message)) return moreExamples(lesson, message);
      else if (cmd === "example") out = exampleFor(lesson);
      else if (cmd === "hint") out = hintFor(lesson);
      else if (isDontKnow(message)) out = afterCheck(lesson, "INCORRECT", undefined, { again: await teachAgain(post, scope, lesson, "", signal) });
      else if (half && half !== "WRONG") out = half;
      else if (!half && isEmptyReply(message, check.question)) out = askAgain(lesson);
      else if (looksLikeSideQuestion(message)) return resumeFrom(lesson);
      else {
        const { grade, why } = half
          ? { grade: "INCORRECT", why: "" }
          : await gradeCheck(post, check.question, check.expected, withSaid(lesson, message, check.question), taughtText(lesson), signal);
        if (grade === "NOT_AN_ANSWER") return resumeFrom(lesson);
        out = afterCheck(
          lesson,
          grade === "CORRECT" || grade === "INCORRECT" || grade === "PARTIALLY_CORRECT" ? grade : "UNCERTAIN",
          message,
          { why, again: grade === "INCORRECT" ? await teachAgain(post, scope, lesson, message, signal) : null },
        );
      }
      break;
    }
    case "ready":
      if (choice === "next") out = advance(lesson, "Great, let's go on.");
      else if (choice === "more") return moreExamples(lesson, message);
      else if (choice === "repeat") out = repeatStep(lesson, message);
      else if (choice === "unclear") out = readyAgain(lesson);
      else return resumeFrom(lesson); // a question or remark of its own: answered, then asked again
      break;
    case "explain_back": {
      const pts = lesson.plan.explain_back.points;
      if (cmd === "next" || isDontKnow(message)) out = afterExplainBack(lesson, pts, 0);
      else if (cmd === "repeat") out = repeatStep(lesson, message);
      else if (looksLikeSideQuestion(message)) return resumeFrom(lesson);
      else if (isEmptyReply(message, lesson.plan.explain_back.prompt)) out = askAgain(lesson);
      else {
        const g = await gradePoints(post, lesson.plan.explain_back.prompt, pts, message, signal);
        if (g.notAnswer) return resumeFrom(lesson);
        out = afterExplainBack(lesson, g.missed, g.covered.length);
      }
      break;
    }
    case "exam": {
      const q = examQuestions(lesson)[lesson.exam];
      const half = q ? yesNoFirst(lesson, message, q.question, q.answer_points.join(" ")) : null;
      if (!q) out = finish(lesson);
      else if (cmd === "next" || isDontKnow(message)) out = afterExam(lesson, q.answer_points, 0, { reveal: true });
      else if (cmd === "repeat") out = repeatStep(lesson, message);
      else if (looksLikeSideQuestion(message)) return resumeFrom(lesson);
      else if (half) out = half === "WRONG" ? afterExam(lesson, q.answer_points, 0) : half;
      else if (isEmptyReply(message, q.question)) out = askAgain(lesson);
      else if (q.step !== undefined) {
        // A weak step asked again: checked against what that step taught, like the first time.
        const { grade, why } = await gradeCheck(post, q.question, q.answer_points[0], withSaid(lesson, message, q.question), taughtText({ ...lesson, step: q.step }), signal);
        if (grade === "NOT_AN_ANSWER") return resumeFrom(lesson);
        const right = grade === "CORRECT" || grade === "PARTIALLY_CORRECT";
        out = afterExam(lesson, grade === "CORRECT" ? [] : q.answer_points, right ? 1 : 0, { why, reveal: grade === "UNCERTAIN", unchecked: grade === "UNCERTAIN" });
      } else {
        const g = await gradePoints(post, q.question, q.answer_points, withSaid(lesson, message, q.question), signal);
        if (g.notAnswer) return resumeFrom(lesson);
        out = afterExam(lesson, g.missed, g.covered.length);
      }
      break;
    }
  }
  if (!out) return null;
  if (out.completed && out.state) {
    void post("/auth/topic-lesson/complete", { ...scopeBody(scope), topic_index: out.state.topicIndex, ...partsBody(out) });
  } else if (out.parts?.length && out.state) {
    void post("/auth/topic-lesson/complete", { ...scopeBody(scope), topic_index: out.state.topicIndex, ...partsBody(out), finished: false });
  }
  return reply(out);
}
