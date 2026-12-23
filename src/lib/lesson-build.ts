/**
 * Typed AI Tutor: a picked lesson that is not ready yet is built in the background, with progress
 * on screen, and starts by itself. AI Voice does the same on its server (ai-tutor-backend-voice
 * tutor/lesson-wait.ts + voice.service.ts waitForLesson): keep the wording and rules alike.
 */
import type { LessonBuild } from "@/types/voice";
import type { TopicLessonPayload } from "@/lib/topic-lesson";
import type { PostJson } from "@/lib/text-lesson";

/** How long a message waits for the lesson before the card takes over (a saved lesson takes ~2 s). */
export const LESSON_GRACE_MS = 6000;

type BuildReply = Partial<TopicLessonPayload> & {
  found?: boolean;
  progress?: { status?: string; retry_in?: number };
  ready_topics?: { topic_index: number; topic_title: string }[];
};

export type LessonBuildHandle = {
  /** The lesson, or null when the first try gave none (see card()). */
  first: Promise<TopicLessonPayload | null>;
  card: () => LessonBuild;
  stop: () => void;
};

export function startLessonBuild(opts: {
  post: PostJson;
  /** Body fields naming the board, class, subject and chapter. */
  scope: Record<string, unknown> & { chapter_ids: string[] };
  topicIndex: number;
  topicTitle: string;
  /** Card for the screen; null = take it away. */
  onChange: (card: LessonBuild | null) => void;
  /** The lesson came after the student was told to wait: start it. */
  onReady: (lesson: TopicLessonPayload) => void;
  /** Free to start: no answer being written, nothing half-typed. */
  isQuiet: () => boolean;
  /** The student went on with another lesson meanwhile: offer this one instead of starting it. */
  isElsewhere: () => boolean;
}): LessonBuildHandle {
  const { post, topicIndex, topicTitle } = opts;
  const ctl = new AbortController();
  const { signal } = ctl;
  let retryAt = 0;
  let card: LessonBuild = { topicIndex, topicTitle, status: "building", percent: 0, stage: "", readyTopics: [] };
  let settle: (r: TopicLessonPayload | null) => void = () => undefined;
  const first = new Promise<TopicLessonPayload | null>((done) => (settle = done));

  const now = (): LessonBuild =>
    card.status === "waiting" ? { ...card, retryInSec: Math.max(0, Math.round((retryAt - Date.now()) / 1000)) } : card;
  const show = (next: Partial<LessonBuild>) => {
    card = { ...card, ...next };
    if (!signal.aborted) opts.onChange(now());
  };
  const pause = (ms: number) =>
    new Promise<void>((done) => {
      const t = setTimeout(done, ms);
      signal.addEventListener("abort", () => (clearTimeout(t), done()), { once: true });
    });

  const run = async () => {
    while (!signal.aborted) {
      const poll = setInterval(() => {
        void post<{ status?: string; percent?: number; stage?: string }>(
          "/auth/topic-lesson/progress",
          { chapter_ids: opts.scope.chapter_ids, topic_index: topicIndex },
          signal,
        ).then((p) => {
          // A slow answer from before the build ended must not undo "waiting" / "ready".
          if (p?.status !== "building" || card.status !== "building") return;
          show({ percent: Math.max(p.percent ?? 0, card.percent), stage: p.stage ?? "" });
        });
      }, 1500);
      let body: BuildReply | null;
      try {
        body = await post<BuildReply>("/auth/topic-lesson", { ...opts.scope, topic_index: topicIndex }, signal);
      } finally {
        clearInterval(poll);
      }
      if (signal.aborted) return;
      const readyTopics = (body?.ready_topics ?? []).map((t) => ({ topicIndex: t.topic_index, topicTitle: t.topic_title }));

      if (body?.found) {
        settle(body as TopicLessonPayload);
        await pause(300); // the message that asked, if still waiting, takes it and stops this build
        if (signal.aborted) return;
        if (opts.isElsewhere()) return show({ status: "ready", percent: 100, stage: "" });
        while (!opts.isQuiet()) {
          if (card.status !== "ready") show({ status: "ready", percent: 100, stage: "" });
          await pause(500);
          if (signal.aborted) return;
        }
        opts.onReady(body as TopicLessonPayload);
        return;
      }
      if (body?.progress?.status !== "waiting") {
        show({ status: "failed", percent: 0, stage: "", readyTopics });
        settle(null);
        return;
      }
      // A few seconds past the limit; long limits are re-checked, they often end early.
      const delaySec = Math.min(Math.max((body.progress.retry_in ?? 60) + 3, 10), 900);
      retryAt = Date.now() + delaySec * 1000;
      show({ status: "waiting", percent: 0, stage: "", readyTopics });
      settle(null);
      await pause(delaySec * 1000);
      show({ status: "building" });
    }
  };
  void run()
    .catch(() => show({ status: "failed", percent: 0, stage: "" }))
    .finally(() => settle(null));

  return {
    first,
    card: now,
    stop: () => {
      if (signal.aborted) return;
      ctl.abort();
      settle(null);
      opts.onChange(null);
    },
  };
}

// --- What the tutor writes ------------------------------------------------------------------

/** "in about 10 minutes", "in less than a minute" */
export function aboutTime(sec: number): string {
  if (sec < 50) return "in less than a minute";
  const min = Math.max(1, Math.round(sec / 60));
  return `in about ${min} minute${min === 1 ? "" : "s"}`;
}

const bare = (title: string) => title.replace(/[?.!]+$/, "");

function meanwhile(card: LessonBuild): string {
  const other = card.readyTopics.find((t) => t.topicIndex !== card.topicIndex);
  return other
    ? `Topic ${other.topicIndex + 1}, **${bare(other.topicTitle)}**, is ready now. Type **start topic ${other.topicIndex + 1}** to open it.`
    : "You can ask me any question while you wait.";
}

/** Written once, when the student has picked a topic that is not ready. */
export function lessonWaitText(card: LessonBuild): string {
  if (card.status === "failed")
    return `Sorry, I couldn't get this lesson ready. Type **start topic ${card.topicIndex + 1}** to try again. ${meanwhile(card)}`;
  if (card.status === "waiting")
    return `This lesson isn't ready yet, because our AI helper is very busy. I'll try again ${aboutTime(card.retryInSec ?? 60)}, and start it when it's ready. ${meanwhile(card)}`;
  return `I'm preparing this lesson now, and I'll start as soon as it's ready. ${meanwhile(card)}`;
}

/** Answer to "okay", "how long?", "why, what is the reason?" while waiting. */
export function lessonStatusText(card: LessonBuild): string {
  const topic = `Topic ${card.topicIndex + 1}`;
  if (card.status === "waiting")
    return `${topic} isn't ready yet, because our AI helper is very busy. I'll try again ${aboutTime(card.retryInSec ?? 60)}. ${meanwhile(card)}`;
  return `${topic} is about ${card.percent}% ready. I'll start it as soon as it's done.`;
}

const WAIT_REMARK =
  /^(?:(?:ok(?:ay)?|yes|yeah|yep|sure|fine|alright|hello|hi|hey|hmm+|um+|so|and|then|well|please|now)[\s,.!?]*)+$|\bwhat(?:'?s| is)? (?:going on|happening|happened|the (?:reason|status))\b|\b(?:how (?:long|much (?:time|longer|more))|(?:is|are) (?:it|you|topic \w+|(?:the|my) lesson) ready|not ready|(?:the|what) reason|still (?:waiting|loading|preparing)|are you there|what are you doing)\b|^why(?: not)?[\s.!?]*$/i;

/** A remark about the wait itself, not a question about the subject. */
export function isWaitingRemark(message: string): boolean {
  const t = (message || "").trim();
  return !!t && t.split(/\s+/).length <= 9 && WAIT_REMARK.test(t);
}
