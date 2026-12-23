/**
 * Run: npx tsx src/lib/lesson-build.test.ts
 * A picked lesson built in the background of the typed chat (simulated time, network stubbed).
 */
import assert from "node:assert/strict";
import { mock } from "node:test";
import type { LessonBuild } from "@/types/voice";
import { startLessonBuild, type LessonBuildHandle } from "./lesson-build";
import { scopeBody, textLessonTurn, WHICH_TOPIC_PROMPT, type PostJson, type TextLesson } from "./text-lesson";

mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1_000_000 });
const pass = async (ms: number) => {
  for (let t = 0; t < ms; t += 250) {
    mock.timers.tick(250);
    for (let i = 0; i < 20; i++) await Promise.resolve();
  }
};
const scope = { board: "CBSE", classLevel: "CLASS_8", subject: "M", chapterIds: ["759"], chapterNames: ["5"] };
const titles = ["Is This a Multiple Of?", "Checking Divisibility Quickly", "Digits in Disguise"];
const step = {
  title: "S", pages: [1], explain: "E.", example: "", connect: "", figures: [], key_points: [], key_terms: [], misconception: "",
  check: { type: "recall", question: "Q?", answer: "A" }, reteach: "R.",
};
const lesson = (i: number) => ({
  found: true, topic_index: i, topic_title: titles[i], total_topics: 3, next_topic_title: "", figures: {},
  plan: { hook: "", steps: [step], explain_back: { prompt: "P", points: ["a"] }, summary: ["s"], exam_questions: [] },
});
const busy = { found: false, progress: { status: "waiting", retry_in: 600 }, ready_topics: [{ topic_index: 2, topic_title: titles[2] }] };

function chat(build: (i: number) => unknown) {
  let pct = 10;
  const post = (async (path: string, raw: unknown) => {
    const b = raw as { topic_ref?: string; topic_index?: number | null; resolve_only?: boolean };
    if (path.endsWith("/progress")) return { status: "building", percent: (pct += 10), stage: "Writing the lesson steps" };
    if (b.resolve_only) {
      const m = /topic (\d)/i.exec(b.topic_ref || "");
      return m ? { ...lesson(Number(m[1]) - 1), plan: undefined } : { found: false };
    }
    return build(b.topic_index!);
  }) as PostJson;
  const cards: (LessonBuild | null)[] = [];
  const s = { quiet: true, elsewhere: false, started: 0, ready: null as TopicLessonPayload | null, lesson: null as TextLesson | null, handle: null as LessonBuildHandle | null, cards };
  const say = async (t: string, extra: { lessonReady?: TopicLessonPayload; signal?: AbortSignal } = {}) => {
    const r = await textLessonTurn(t, s.lesson, scope, {
      post, mode: "lesson", waiting: s.handle, ...extra,
      startBuild: (topicIndex, topicTitle) => {
        s.handle?.stop();
        return (s.handle = startLessonBuild({
          post, scope: scopeBody(scope), topicIndex, topicTitle,
          onChange: (c) => { cards.push(c); if (!c) s.handle = null; },
          onReady: (ready) => { s.started += 1; s.ready = ready; s.handle = null; },
          isQuiet: () => s.quiet, isElsewhere: () => s.elsewhere,
        }));
      },
    });
    if (r?.kind === "reply") s.lesson = r.lesson;
    return r;
  };
  return { s, say };
}
const text = (r: Awaited<ReturnType<typeof textLessonTurn>>) => (r?.kind === "reply" ? r.text : `(${r?.kind ?? "chat"})`);

// Saved lesson: opens at once, no card.
{
  const { s, say } = chat(lesson);
  assert.match(text(await say("start topic 2")), /^### Sure! Let's learn topic 2, Checking Divisibility Quickly\.[\s\S]*Your turn/);
  assert.ok(s.cards.every((c) => c === null));
}
// Slow build: the card shows rising progress, the chat stays free, the lesson starts by itself.
{
  let finish: (v: unknown) => void = () => undefined;
  const { s, say } = chat(() => new Promise((r) => (finish = r)));
  const turn = say("start topic 2");
  await pass(6500);
  assert.match(text(await turn), /preparing this lesson now/);
  const pcts = s.cards.map((c) => c!.percent);
  assert.ok(pcts.length >= 3 && pcts.every((p, i) => !i || p >= pcts[i - 1]), String(pcts));
  assert.match(text(await say("how long?")), /Topic 2 is about \d+% ready/);
  assert.match(text(await say("start topic 2")), /% ready/); // asked again: no second build
  assert.equal(await say("What is a prime number?"), null); // answered by the normal chat
  s.quiet = false; // an answer is being written, or the student is typing
  finish(lesson(1));
  await pass(2000);
  assert.equal(s.started, 0);
  assert.equal(s.cards.at(-1)!.status, "ready");
  s.quiet = true;
  await pass(1000);
  assert.equal(s.started, 1);
  assert.equal(s.ready?.topic_index, 1);
}
// The self-started turn opens the lesson with its own opening line.
{
  const builds: number[] = []; // the next topic is still prepared early
  const { say } = chat((i) => (builds.push(i), new Promise(() => undefined))); // a second fetch would never come back
  const out = text(await say("Start topic 2", { lessonReady: lesson(1) as unknown as TopicLessonPayload }));
  assert.match(out, /^### Your lesson is ready! Let's learn topic 2/);
  assert.doesNotMatch(out, /preparing/);
  assert.ok(!builds.includes(1), String(builds));
}
// AI busy: countdown, a ready topic, a new try by itself.
{
  let tries = 0;
  const { s, say } = chat((i) => (++tries === 1 ? busy : lesson(i)));
  assert.match(text(await say("start topic 2")), /again in about 10 minutes[\s\S]*Topic 3, \*\*Digits in Disguise\*\*, is ready now/);
  assert.equal(s.cards.at(-1)!.retryInSec, 603);
  await pass(300_000);
  assert.match(text(await say("Why what is the reason?")), /very busy.*about 5 minutes/);
  await pass(310_000);
  assert.deepEqual([tries, s.started], [2, 1]);
}
// Went on with another lesson: offered, not started; then it opens when asked.
{
  let tries = 0;
  const { s, say } = chat((i) => (++tries === 1 ? busy : lesson(i)));
  await say("start topic 2");
  s.elsewhere = true;
  await pass(610_000);
  assert.deepEqual([s.started, s.cards.at(-1)!.status], [0, "ready"]);
  assert.match(text(await say("Start topic 2")), /Let's learn topic 2/);
}
// Failed build: said once, not retried. Stop: nothing starts later.
{
  let tries = 0;
  const { s, say } = chat(() => (tries++, { found: false, progress: { status: "failed" } }));
  assert.match(text(await say("start topic 1")), /couldn't get this lesson ready/);
  await pass(60_000);
  assert.deepEqual([tries, s.cards.at(-1)!.status], [1, "failed"]);
}
{
  const { s, say } = chat(() => new Promise(() => undefined));
  const ctl = new AbortController();
  const turn = say("start topic 2", { signal: ctl.signal });
  await pass(1000);
  ctl.abort();
  assert.match(text(await turn), /^Stopped\./);
  assert.equal(s.handle, null);
}
// Lists and unknown topics as before.
{
  const { say } = chat(lesson);
  assert.equal(await say("Can you list out the topics?"), null);
  assert.equal(text(await say("okay")), WHICH_TOPIC_PROMPT);
}
mock.timers.reset();
console.log("lesson-build: all checks passed");
