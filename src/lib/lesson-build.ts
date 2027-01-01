/**
 * Typed AI Tutor: a picked lesson that is not ready yet is built in the background, with progress
 * on screen; the chat teaches the topic meanwhile, and the card then offers the lesson. AI Voice does the same on its server (ai-tutor-backend-voice
 * tutor/lesson-wait.ts + voice.service.ts waitForLesson).
 */
import type { LessonBuild } from "@/types/voice";
import type { TopicLessonPayload } from "@/lib/topic-lesson";
import type { PostJson } from "@/lib/text-lesson";

/** How long a message waits for the lesson before the chat teaches the topic itself (a saved lesson takes ~2 s). */
export const LESSON_GRACE_MS = 3500;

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


