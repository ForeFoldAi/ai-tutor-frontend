/**
 * Run: npx tsx src/lib/text-lesson.test.ts
 * Text-chat lesson turns with the network stubbed (topic plan, grading, completion).
 */
import assert from "node:assert/strict";

type Call = { path: string; body: Record<string, unknown> };
const calls: Call[] = [];
let grade = "CORRECT";
const step = (n: number) => ({
  title: `Part ${n}`, pages: [5], explain: `Explanation ${n}.`, example: "", connect: "",
  figures: n === 1 ? ["7.8"] : [], key_points: [`Note ${n}`], key_terms: [], misconception: "",
  check: { type: "recall", question: `Question ${n}?`, answer: `Answer ${n}` }, reteach: `Simpler ${n}.`,
});
const plan = {
  found: true, topic_index: 3, topic_title: "What Leads to Urbanisation?", total_topics: 7,
  next_topic_title: "Cities as Cultural Hubs",
  plan: {
    hook: "", steps: [step(1), step(2)],
    explain_back: { prompt: "Explain it back.", points: ["P1", "P2"] }, summary: ["S1"],
    exam_questions: [{ marks: 1, question: "Define it.", answer_points: ["a"] }],
  },
  figures: { "7.8": { url: "/img/7.8.png", figure_number: "7.8" } },
};
const post = (async (path: string, raw: unknown) => {
  const body = raw as Record<string, unknown>;
  calls.push({ path, body });
  let out: unknown = {};
  if (path === "/auth/topic-lesson") {
    out = /topic 4|next topic/i.test(String(body.topic_ref)) || body.topic_index === 3 ||
      (body.match_content && /urbanis/i.test(String(body.topic_ref)))
      ? (body.resolve_only ? { found: true, topic_index: 3, topic_title: plan.topic_title, total_topics: 7, next_topic_title: "" } : plan)
      : body.topic_index === 4 ? { found: false } : { found: false };
  } else if (path === "/auth/topic-lesson/grade") out = body.points ? { covered: [0] } : { grade };
  else if (path === "/auth/topic-lesson/complete") out = { ok: true };
  return out;
}) as import("./text-lesson").PostJson;

const { textLessonTurn } = await import("./text-lesson");
const scope = { board: "CBSE", classLevel: "CLASS_8", subject: "Social", chapterIds: ["790"], chapterNames: ["Ch 7"] };

// Not a lesson message, no lesson running.
assert.equal(await textLessonTurn("what is urbanisation?", null, scope, { post }), null);

let r = await textLessonTurn("Let's start topic 4", null, scope, { post });
assert.equal(r?.kind, "reply");
if (r?.kind !== "reply") throw new Error();
assert.match(r.text, /^### Sure! Let's learn topic 4, What Leads to Urbanisation\./);
assert.match(r.text, /### Step 1 of 2: Part 1/);
assert.match(r.text, /\*\*Your turn:\*\* Question 1\?/);
assert.deepEqual(r.images.map((i) => i.figure_number), ["7.8"]);
assert.equal(r.card?.step, 1);
let lesson = r.lesson;

// A side question goes to normal chat, then back to the lesson.
const side = await textLessonTurn("What does megacity mean?", lesson, scope, { post });
assert.equal(side?.kind, "resume");
if (side?.kind !== "resume") throw new Error();
assert.equal(side.text, "Now, back to our lesson question: Question 1?");
assert.match(side.lessonContext, /What Leads to Urbanisation/);
assert.equal(side.card.sideQuestion, true);

// list steps stays in the lesson (does not resume to RAG).
const listed = await textLessonTurn("list all the 10 parts", lesson, scope, { post });
assert.equal(listed?.kind, "reply");
if (listed?.kind !== "reply") throw new Error();
assert.match(listed.text, /Teaching steps/);

// Wrong once -> re-teach; then right -> step 2.
grade = "INCORRECT";
r = await textLessonTurn("something wrong", lesson, scope, { post });
if (r?.kind !== "reply") throw new Error();
assert.match(r.text, /Not quite\. You said "something wrong", but that's not it\. Let me explain it another way\.\n\nSimpler 1\./);
lesson = r.lesson;
grade = "CORRECT";
r = await textLessonTurn("Answer 1", lesson, scope, { post });
if (r?.kind !== "reply") throw new Error();
// The step is settled: the student chooses "next step" or "more examples".
assert.equal(r.lesson?.phase, "ready");
assert.match(r.text, /Shall we move on to step 2, Part 2, or would you like more examples of this step\?$/);
assert.doesNotMatch(r.text, /### Step 2/);
lesson = r.lesson;
const more = await textLessonTurn("1 more plz", lesson, scope, { post });
if (more?.kind !== "resume") throw new Error("more examples go to the chat");
assert.match(more.ask || "", /^Give me 1 more example of "Part 1"/);
assert.match(more.text, /^Shall we move on to step 2/);
const doubt = await textLessonTurn("why is it called that?", lesson, scope, { post });
assert.ok(doubt?.kind === "resume" && !doubt.ask);
const unsure = await textLessonTurn("no", lesson, scope, { post });
assert.ok(unsure?.kind === "reply" && /more examples/.test(unsure.text) && unsure.lesson?.phase === "ready");
const redo = await textLessonTurn("didnt get it", lesson, scope, { post });
assert.ok(redo?.kind === "reply" && /Simpler 1\./.test(redo.text) && redo.lesson?.phase === "ready");
r = await textLessonTurn("k nxt", lesson, scope, { post });
if (r?.kind !== "reply") throw new Error();
assert.match(r.text, /### Step 2 of 2/);
lesson = r.lesson;

const early = await textLessonTurn("gimme more exmples", lesson, scope, { post });
assert.ok(early?.kind === "resume" && /open question: Question 2/.test(early.ask || ""));
r = await textLessonTurn("Answer 2", lesson, scope, { post });
if (r?.kind !== "reply") throw new Error();
assert.match(r.text, /explain the topic in your own words, or would you like more examples/);
r = await textLessonTurn("yes", r.lesson, scope, { post });
if (r?.kind !== "reply") throw new Error();
assert.match(r.text, /\*\*Explain it back:\*\* Explain it back\./);
lesson = r.lesson;
r = await textLessonTurn("P1 only", lesson, scope, { post });
if (r?.kind !== "reply") throw new Error();
assert.match(r.text, /1 of the 2 main ideas\. You also need: \n- P2/);
assert.match(r.text, /Question 1 \(1 mark\):\*\* Define it\./);
lesson = r.lesson;
r = await textLessonTurn("a", lesson, scope, { post });
if (r?.kind !== "reply") throw new Error();
assert.match(r.text, /Full marks!/);
assert.match(r.text, /### Topic summary\n- S1/);
assert.equal(r.lesson?.phase, "done");
await new Promise((res) => setTimeout(res, 10));
assert.ok(calls.some((c) => c.path === "/auth/topic-lesson/complete" && c.body.topic_index === 3), "topic marked complete");

// After the topic: "answers of the questions" repeats the test with its answers.
const doneLesson = r.lesson;
const recap = await textLessonTurn("Can you tell me the answers of 3 questions?", doneLesson, scope, { post });
if (recap?.kind !== "reply") throw new Error("test answers after the topic");
assert.match(recap.text, /^Sure, here are the test questions with the answers to write\./);
assert.match(recap.text, /\*\*Question 1 \(1 mark\):\*\*/);
assert.match(recap.text, /\*\*Answer:\*\*\n- /);
const first = await textLessonTurn("I mean first question", doneLesson, scope, { post });
if (first?.kind !== "reply") throw new Error();
assert.match(first.text, /^Sure, here is question 1 with its answer\./);
assert.equal(await textLessonTurn("what is a megacity?", doneLesson, scope, { post }), null);

// "4" after the topic list starts topic 4.
const picked = await textLessonTurn("4", null, scope, {
  post,
  lastTutorText: "1. Natural resources\n2. Uses\n3. Renewable\n4. Urbanisation\n\nWhich topic would you like to learn first?",
});
if (picked?.kind !== "reply") throw new Error("bare number after the topic list");
assert.ok(calls.some((c) => c.path === "/auth/topic-lesson" && c.body.topic_ref === "start topic 4"), "asked for topic 4");
assert.match(picked.text, /Let's learn topic 4/);
assert.equal(await textLessonTurn("3", null, scope, { post, lastTutorText: "What is 1 + 2?" }), null);

// Pause and resume the same topic where it stopped.
const mid = (await textLessonTurn("start topic 4", null, scope, { post })) as { lesson: never };
const paused = await textLessonTurn("stop the lesson", mid.lesson, scope, { post });
if (paused?.kind !== "reply") throw new Error();
assert.equal(paused.card, null);
assert.equal(paused.lesson?.paused, true);
const resumed = await textLessonTurn("continue topic 4", paused.lesson, scope, { post });
if (resumed?.kind !== "reply") throw new Error();
assert.match(resumed.text, /^Let's continue topic 4\.\n\n### Step 1 of 2/);

// ask_first: first utterance is question-only (no notes / full explain dump).
{
  const { startLesson, stepSpeech, afterAskFirst, afterAskFirstCorrect, checkQuestion } = await import("./topic-lesson");
  const askPlan = {
    found: true,
    topic_index: 0,
    topic_title: "Urbanisation",
    total_topics: 1,
    next_topic_title: "",
    plan: {
      hook: "",
      steps: [
        {
          ...step(1),
          title: "What is Urbanisation?",
          move: "ask_first" as const,
          explain: "Urbanisation means people move from villages to cities.",
          key_points: ["People move to cities."],
          check: { type: "recall" as const, question: "What is the main definition of urbanisation?", answer: "Moving to cities" },
        },
      ],
      explain_back: { prompt: "Explain.", points: ["P1"] },
      summary: ["S1"],
      exam_questions: [],
      hard_terms: [
        { term: "Urbanisation", meaning: "Moving to cities", first_step: 0 },
        { term: "NCR", meaning: "Area around Delhi", first_step: 2 },
      ],
    },
    figures: {},
  };
  const s0 = startLesson(askPlan, "text");
  assert.ok(s0);
  assert.equal(s0!.askFirstPending, true);
  const first = stepSpeech(s0!);
  assert.match(first, /Before I explain/);
  assert.doesNotMatch(first, /Write in your notes/);
  assert.doesNotMatch(first, /Urbanisation means people move/);
  assert.doesNotMatch(first, /\*\*Your turn:\*\*/); // ask beat is question-only, no stacked turn label
  const taught = afterAskFirst(s0!, "Good thinking.");
  assert.equal(taught.state?.askFirstPending, false);
  assert.match(taught.say, /Urbanisation means people move/);
  assert.match(taught.say, /Write in your notes/);
  assert.doesNotMatch(taught.say, /Everyday link/);
  // A right think-first answer is credited and the lesson moves on — no identical re-ask.
  const credited = afterAskFirstCorrect(s0!);
  assert.equal(credited.state?.correct, 1);
  assert.equal(credited.state?.asked, 1);
  assert.equal(credited.state?.phase, "ready"); // settled: next step or more examples
  assert.doesNotMatch(credited.say, /What is the main definition of urbanisation/);
  assert.match(credited.say, /that's right/);

  const drawQ = checkQuestion({
    ...step(1),
    title: "Building a Rhombus",
    move: "visual",
    check: { type: "do", question: "Draw a rhombus with one angle of 60 degrees.", answer: "All sides equal" },
  });
  assert.match(drawQ, /tap Rhombus/i);
  assert.doesNotMatch(drawQ, /\bDraw\b/);

  // visual/lab moves must not use the full Everyday link / notes / terms template.
  const visualPlan = {
    ...askPlan,
    plan: {
      ...askPlan.plan,
      hook: "",
      steps: [
        {
          ...step(1),
          title: "Building a Rhombus",
          move: "visual" as const,
          explain: "A rhombus has four equal sides.",
          connect: "It looks like a diamond on a playing card.",
          key_points: ["All four sides are equal.", "Not always a square.", "Use the visual."],
          key_terms: [{ term: "rhombus", meaning: "Four equal sides" }],
          misconception: "Don't think a rhombus must have right angles.",
          interactive: { kind: "math_lesson" as const, query: "rhombus equal sides" },
          check: { type: "do" as const, question: "Draw a rhombus.", answer: "All sides equal" },
        },
      ],
    },
  };
  const vs = startLesson(visualPlan, "text");
  assert.ok(vs);
  const visualSay = stepSpeech(vs!);
  assert.match(visualSay, /A rhombus has four equal sides/);
  assert.match(visualSay, /It looks like a diamond/); // woven connect, no label
  assert.doesNotMatch(visualSay, /Everyday link/);
  assert.doesNotMatch(visualSay, /We'll use the interactive visual/);
  assert.doesNotMatch(visualSay, /Write in your notes/);
  assert.match(visualSay, /Hold onto this/);
  assert.doesNotMatch(visualSay, /Key terms|Words to know/); // terms off for visual
  assert.doesNotMatch(visualSay, /\*\*Your turn:\*\*/); // do-style: bare question
  assert.match(visualSay, /tap Rhombus/i);
}

{
  const { startLesson, stepSpeech } = await import("./topic-lesson");
  // Class 8 Area, step 2: the picture uses the example's 7 cm and 4 cm, but figure_read hid the example.
  const pictured = (example: string, params: Record<string, unknown>) => ({
    found: true, topic_index: 0, topic_title: "Area", total_topics: 1, next_topic_title: "",
    plan: { hook: "", summary: [], exam_questions: [], explain_back: { prompt: "", points: [] }, steps: [{
      title: "Triangles from Rectangles", pages: [2], move: "figure_read" as const,
      explain: "A diagonal cuts a rectangle into two equal triangles. Use 1/2 times base times height.",
      example, connect: "", figures: [], key_points: [], key_terms: [], misconception: "", reteach: "",
      check: { type: "recall" as const, question: "What is the formula?", answer: "1/2 × base × height" },
      scene: { template: "triangle_half_rect", steps: ["Draw it."], params },
    }] },
  });
  const ex = "Triangle with base 7 cm and height 4 cm has area 1/2 × 7 × 4 = 14 cm².";
  const say = stepSpeech(startLesson(pictured(ex, { base: 7, height: 4, apex: 0 }), "text")!);
  assert.match(say, /From your textbook: Triangle with base 7 cm/);
  // a picture whose numbers are already in the explanation does not pull in the example
  const quiet = stepSpeech(startLesson(pictured(ex, { base: 2, height: 2 }), "text")!);
  assert.doesNotMatch(quiet, /From your textbook/);
}

// Normal reply / Topic lesson toggle.
{
  const { resumeAfterToggle, WHICH_TOPIC_PROMPT } = await import("./text-lesson");
  // Normal reply: even a topic request is answered normally.
  assert.equal(await textLessonTurn("Let's start topic 4", null, scope, { post, mode: "normal" }), null);
  // An ordinary question or sum is answered by the chat: it never opens a lesson (live test 2027-01-01).
  calls.length = 0;
  for (const q of ["what is urbanisation?", "one angle is 70 find others", "give me one question"])
    assert.equal(await textLessonTurn(q, null, scope, { post, mode: "lesson" }), null, q);
  assert.equal(calls.length, 0);
  const opened = await textLessonTurn("start topic 4", null, scope, { post, mode: "lesson" });
  if (opened?.kind !== "reply") throw new Error("lesson mode should open a lesson");
  assert.match(opened.text, /Let's learn topic 4, What Leads to Urbanisation/);
  // Practice inside a lesson pauses it, so the next message is not marked as the lesson's answer.
  const practice = await textLessonTurn("give me one question", opened.lesson, scope, { post, mode: "lesson" });
  assert.ok(practice?.kind === "chat" && practice.lesson?.paused);
  assert.equal(await textLessonTurn("90", practice.lesson, scope, { post, mode: "lesson" }), null);
  const thinking = { ...opened.lesson!, phase: "hook" as const };
  assert.equal((await textLessonTurn("one angle is 70 find others", thinking, scope, { post, mode: "lesson" }))?.kind, "resume");
  // Ordinary talk and questions no topic teaches: the chat answers them (screenshot 2026-12-29).
  calls.length = 0;
  assert.equal(await textLessonTurn("can you hear me?", null, scope, { post, mode: "lesson" }), null);
  assert.equal(calls.length, 0); // not even looked up as a topic
  assert.equal(await textLessonTurn("who is the prime minister of india?", null, scope, { post, mode: "lesson" }), null);
  // Mid-lesson it is answered and the open question comes back; nothing is marked wrong.
  const chat = await textLessonTurn("can u hear me", opened.lesson, scope, { post, mode: "lesson" });
  assert.ok(chat?.kind === "resume" && /Question 1\?/.test(chat.text));
  // A topic number this chapter does not have: ask which topic, and "2" then picks topic 2.
  const unsure = await textLessonTurn("start topic 50", null, scope, { post, mode: "lesson" });
  if (unsure?.kind !== "reply") throw new Error();
  assert.equal(unsure.text, WHICH_TOPIC_PROMPT);
  assert.equal(unsure.lesson, null);
  const { topicPick } = await import("./topic-lesson");
  assert.equal(topicPick("2", WHICH_TOPIC_PROMPT), "start topic 2");
  // A lesson paused by the toggle: Normal reply leaves it alone, switching back resumes it.
  const paused = { ...opened.lesson!, paused: true };
  assert.equal(await textLessonTurn("Answer 1", paused, scope, { post, mode: "normal" }), null);
  const back = await textLessonTurn("Continue topic 4", paused, scope, { post, mode: "lesson" });
  if (back?.kind !== "reply") throw new Error();
  assert.match(back.text, /^Let's continue topic 4\./);
  assert.equal(back.lesson?.paused, false);
  assert.equal(back.lesson?.step, paused.step);
  assert.match(resumeAfterToggle(paused).text, /^Let's continue topic 4\./);
}

// Topic found but its plan cannot be built (AI out of quota): the chat teaches that topic now.
{
  const noPlan = (async (path: string, raw: unknown) => {
    const body = raw as Record<string, unknown>;
    if (path === "/auth/topic-lesson" && body.resolve_only)
      return { found: true, topic_index: 0, topic_title: "1.1 Square Numbers", total_topics: 3, next_topic_title: "" };
    return null; // the full plan request fails
  }) as import("./text-lesson").PostJson;
  const taught = await textLessonTurn("start topic 1", null, scope, { post: noPlan, mode: "lesson" });
  assert.deepEqual(taught, { kind: "chat", ask: "Teach me topic 1: 1.1 Square Numbers", lesson: undefined });
}

// "list the topics" in lesson mode: the chat lists the topics, no lesson is opened.
{
  const { isTopicsListRequest } = await import("./text-lesson");
  for (const m of ["list the topics", "List all topics", "what topics are in this chapter?", "topics?",
    "show me the topics", "which topics are left", "how many topics", "table of contents"])
    assert.equal(isTopicsListRequest(m), true, m);
  for (const m of ["what is urbanisation?", "1.1 square numbers", "start topic 2", "explain square numbers"])
    assert.equal(isTopicsListRequest(m), false, m);
  calls.length = 0;
  assert.equal(await textLessonTurn("list the topics", null, scope, { post, mode: "lesson" }), null);
  assert.equal(calls.length, 0);
  // "start topic 4" still opens the lesson.
  const start = await textLessonTurn("start topic 4", null, scope, { post, mode: "lesson" });
  assert.equal(start?.kind, "reply");
}

// How students text, and asking about the whole chapter.
{
  const { stepChoice, isChapterSummaryRequest, isSmallTalk, isDontKnow, lessonCommand, startLesson } = await import("./topic-lesson");
  const says: [string, string[]][] = [
    ["next", ["next", "nxt", "k nxt", "ok", "okkk", "kk", "s", "yesss", "ya", "yes pls", "next step", "nxt stp plz", "lets go to next step", "move on", "mov to next", "continue", "got it", "understood", "i undrstood", "ok i understood this well now move to the next step please", "no need", "no more examples", "enough examples, next", "i dont need more examples", "no thanks", "skip", "done sir", "what next?", "👍"]],
    ["more", ["more", "1 more", "one more plz", "more examples", "more exmples pls", "need more egs", "i want one more example", "can u give me another example?", "gimme 2 more exampls", "example", "yes more", "next example", "anothr one", "some more examples of square numbers", "didnt understand, give more examples", "practice more"]],
    ["repeat", ["explain again", "expln agn", "i didnt understand", "not clear", "didnt get it", "once more", "repeat", "confused", "no i dont understand"]],
    ["stop", ["stop", "stop the lesson", "pause"]],
    ["unclear", ["no", "nope", "wait", "not yet", "hmm"]],
  ];
  for (const [want, msgs] of says) for (const m of msgs) assert.equal(stepChoice(m), want, m);
  for (const m of ["why is 4 a square number?", "what is an example of erosion?", "next topic", "nxt topic", "start topic 3", "go to step 3", "list steps", "summarize the chapter", "photosynthesis", "i have a doubt in this", "Leaves make food"])
    assert.equal(stepChoice(m), null, m);
  for (const m of ["Can you summarize the chapters topics present under this chapter?", "summarize this chapter", "sumarize the chaptr plz", "give me a summary of all topics", "chapter summary pls", "what is this chapter about?", "explain the whole chapter"])
    assert.equal(isChapterSummaryRequest(m), true, m);
  for (const m of ["summarize topic 2", "summarize", "what is urbanisation?", "start topic 4", "explain square numbers", "in short, cities grew"])
    assert.equal(isChapterSummaryRequest(m), false, m);
  for (const m of ["can you hear me?", "can u hear me", "hello", "hi sir", "hiii", "are you there?", "how are you?", "who are you", "what's your name?", "thx", "thank you so much", "tell me a joke", "i'm bored", "good morning teacher", "am i audible"])
    assert.equal(isSmallTalk(m), true, m);
  for (const m of ["what is urbanisation?", "how are you able to find the area?", "hello world is a program", "can you hear sound in space?", "start topic 2", "yes", "Leaves", "who made the constitution?", "tell me the story of Birsa Munda"])
    assert.equal(isSmallTalk(m), false, m);
  assert.equal(lessonCommand("bye"), "stop");
  assert.equal(isDontKnow("idk"), true);
  // The student is stuck (user's report, 2027-01-02): comfort first, then teach; nothing is marked.
  calls.length = 0;
  const stuck = await textLessonTurn("i cant say that", { ...startLesson(plan as never, "text")!, phase: "hook" as const }, scope, { post, mode: "lesson" });
  assert.ok(stuck?.kind === "reply" && stuck.text.startsWith("That's okay! You don't need to know the answer yet. Let's understand it together."));
  assert.equal(calls.length, 0);
  assert.equal(lessonCommand("nxt"), "next");
  const q = "Can you summarize the chapters topics present under this chapter?";
  calls.length = 0;
  assert.equal(await textLessonTurn(q, null, scope, { post, mode: "lesson" }), null);
  const open = { ...startLesson(plan as never, "text")!, phase: "check" as const };
  assert.equal((await textLessonTurn(q, open, scope, { post, mode: "lesson" }))?.kind, "resume");
  assert.equal(calls.length, 0);
}

// A question or remark during the practice test is answered, not marked wrong (screenshot 2026-12-21).
{
  const { startLesson } = await import("./topic-lesson");
  const exam = { ...startLesson(plan as never, "text")!, phase: "exam" as const, exam: 0, attempts: 0 };
  const grader = (out: unknown) => (async () => out) as unknown as import("./text-lesson").PostJson;
  const ask = (msg: string, out: unknown) => textLessonTurn(msg, exam, scope, { post: grader(out) });
  const none = { covered: [], not_answer: false };
  assert.equal((await ask("But before that, can we say Rakesh every time in the answer?", none))?.kind, "resume");
  assert.equal((await ask("I said Rakesh only. You said Rakesh every time. Can we refer to Rakesh as he?", none))?.kind, "resume");
  assert.equal((await ask("Yeah, I'm saying Rakesh only.", { covered: [], not_answer: true }))?.kind, "resume");
  const wrong = await ask("something wrong", none);
  assert.equal(wrong?.kind === "reply" && /^Not quite/.test(wrong.text), true);
}

// "Yes" to a "what" question is asked again, never graded.
{
  const { startLesson } = await import("./topic-lesson");
  const start = startLesson(plan as never, "text")!;
  const noPost = (async () => { throw new Error("graded"); }) as unknown as import("./text-lesson").PostJson;
  for (const st of [{ ...start, phase: "check" as const, askFirstPending: false }, { ...start, phase: "exam" as const, exam: 0 }]) {
    st.plan = { ...st.plan, exam_questions: [{ marks: 1, question: "What is it?", answer_points: ["a"] }] };
    st.plan.steps = [{ ...st.plan.steps[0], check: { ...st.plan.steps[0].check, question: "What is it?" } }, st.plan.steps[1]];
    const out = await textLessonTurn("Yes", st, scope, { post: noPost });
    assert.equal(out?.kind === "reply" && /What is it\?$/.test(out.text) && out.lesson === st, true);
  }
}

// ...but "Yes" to a yes/no test question is a real answer.
{
  const { startLesson } = await import("./topic-lesson");
  const st = { ...startLesson(plan as never, "text")!, phase: "exam" as const, exam: 0 };
  st.plan = { ...st.plan, exam_questions: [{ marks: 1, question: "Is 64 a square number?", answer_points: ["Yes"] }] };
  const out = await textLessonTurn("Yes", st, scope, { post });
  assert.equal(out?.kind === "reply" && /^Full marks/.test(out.text), true);
}

// Two wrong answers: the reason, then another way in with a new question; nothing available = the answer.
{
  const st = { title: "S1", pages: [], explain: "E.", example: "", connect: "", figures: [], key_points: [], key_terms: [], misconception: "", reteach: "R.", check: { type: "recall", question: "Why does it grow?", answer: "Work" } };
  const full = { found: true, topic_index: 0, topic_title: "T", total_topics: 1, next_topic_title: "", figures: {}, plan: { hook: "", steps: [st], explain_back: { prompt: "P", points: ["a"] }, summary: [], exam_questions: [] } };
  const { startLesson } = await import("./topic-lesson");
  const sc = { board: "", classLevel: "CLASS_8", subject: "", chapterIds: ["1"], chapterNames: [] };
  for (const have of [true, false]) {
    const paths: string[] = [];
    let grade = "INCORRECT";
    const post = (async (path: string) => {
      paths.push(path);
      if (path.endsWith("/again")) return have ? { explain: "Smaller case.", question: "New one?", answer: "Jobs" } : {};
      return path.endsWith("/grade") ? { grade, why: "You named a building." } : {};
    }) as never;
    const begin = startLesson(full as never, "text")!;
    const one = await textLessonTurn("tall towers", begin, sc, { post });
    assert.ok(one?.kind === "reply" && /You named a building\./.test(one.text), one?.kind);
    assert.ok(!paths.some((p) => p.endsWith("/again"))); // only after a second miss
    const two = await textLessonTurn("big roads", one.lesson, sc, { post });
    assert.ok(two?.kind === "reply");
    if (!have) {
      assert.match(two.text, /The answer is: Work\./);
      continue;
    }
    assert.match(two.text, /Smaller case\.[\s\S]*New one\?/);
    grade = "CORRECT";
    const three = await textLessonTurn("people find jobs", two.lesson, sc, { post });
    assert.deepEqual([three?.lesson?.phase, three?.lesson?.weak], ["ready", [0]]);
  }
}

console.log("text-lesson: all checks passed");

// "Yes" to "Is 6x + 4 always even? Why?": only "Why?" is asked next, and both halves are graded together.
{
  const { startLesson } = await import("./topic-lesson");
  const q = "Is 6x + 4 always even? Why?";
  const st = { title: "S", pages: [], explain: "E.", example: "", connect: "", figures: [], key_points: [], key_terms: [], misconception: "", reteach: "R.", check: { type: "apply", question: q, answer: "Yes, because it has a factor of 2." } };
  const plan = { hook: "", steps: [st, st], explain_back: { prompt: "P", points: ["a"] }, summary: [], exam_questions: [] };
  const begin = startLesson({ found: true, topic_index: 0, topic_title: "T", total_topics: 1, next_topic_title: "", figures: {}, plan } as never, "text") as TextLesson;
  const sent: string[] = [];
  const post = (async (_p: string, b: { answer: string }) => (sent.push(b.answer), { grade: "CORRECT" })) as never;
  const sc = { board: "", classLevel: "", subject: "", chapterIds: [], chapterNames: [] };
  const one = await textLessonTurn("Yes", begin, sc, { post });
  assert.ok(one?.kind === "reply");
  assert.equal(one.text, "That's right. **Why?**");
  assert.deepEqual(sent, []);
  const two = await textLessonTurn("it can be divided by 2", one.lesson, sc, { post });
  assert.ok(two?.kind === "reply");
  assert.deepEqual(sent, ["Yes. it can be divided by 2"]);
  assert.deepEqual([two.lesson?.step, two.lesson?.phase], [0, "ready"]);
  const no = await textLessonTurn("No", begin, sc, { post });
  assert.ok(no?.kind === "reply" && /^Not quite/.test(no.text));
}

// Back after ending a voice call at step 7: a typed answer is checked, and the lesson stays at step 7.
{
  const st = (n: number) => ({ title: `S${n}`, pages: [], explain: "E.", example: "", connect: "", figures: [], key_points: [], key_terms: [], misconception: "", reteach: "R.", check: { type: "recall", question: `Question ${n}?`, answer: "A" } });
  const full = { found: true, topic_index: 0, topic_title: "T", total_topics: 1, next_topic_title: "", figures: {}, plan: { hook: "H?", steps: Array.from({ length: 10 }, (_, i) => st(i + 1)), explain_back: { prompt: "P", points: ["a"] }, summary: [], exam_questions: [] } };
  const post = (async (_p: string, b: { resolve_only?: boolean }) => (b.resolve_only ? { ...full, plan: undefined } : full)) as never;
  const sc = { board: "", classLevel: "", subject: "", chapterIds: ["1"], chapterNames: [] };
  const place = { topicIndex: 0, topicTitle: "T", step: 6 };
  const ans = await textLessonTurn("in want to give ans for expersion 1,2,3,4\n\n1+2-3-4", null, sc, { post, mode: "lesson", place });
  assert.ok(ans?.kind === "resume");
  assert.match(ans.text, /Question 7\?/);
  assert.equal(ans.lesson?.step, 6);
  const go = await textLessonTurn("continue", null, sc, { post, mode: "lesson", place });
  assert.ok(go?.kind === "reply" && /Welcome back! You had reached step 7 of 10/.test(go.text));
  const anew = await textLessonTurn("start topic 1 from the beginning", go.lesson, sc, { post, mode: "lesson", place });
  assert.ok(anew?.kind === "reply" && /I'll teach it in 10 teaching steps/.test(anew.text));
  assert.equal(await textLessonTurn("1+2-3-4", null, sc, { post, mode: "lesson" }), null);
}

// A step in its clear wording: new word, idea, one case to the end, then the question.
{
  const { startLesson, stepSpeech, afterCheck, taughtText } = await import("./topic-lesson");
  const base = plan.plan.steps[0];
  const step = { ...base, clear: true, move: "socratic", explain: "Every locker starts closed.", example: "Follow locker 4. Person 2 closes it.",
    key_terms: [{ term: "toggle", meaning: "change open to closed" }], check: { ...base.check, question: "Is locker 4 open, and why?", answer: "Closed, because Person 2 closed it." } };
  const s = startLesson({ ...plan, plan: { ...plan.plan, hook: "", steps: [step] } } as never, "text")!;
  const said = stepSpeech(s);
  const order = ["**toggle** means", "Every locker starts closed.", "**Let's follow one example:** Follow locker 4.", "**Your turn:** Is locker 4 open"].map((x) => said.indexOf(x));
  assert.ok(order.every((n, i) => n >= 0 && (i === 0 || n > order[i - 1])), said);
  assert.match(taughtText(s), /Person 2 closes it/);
  // Not checked (AI busy): the answer is given, nothing is called right and no marks move.
  const out = afterCheck(s, "UNCERTAIN", "Person 2 opens all lockers");
  assert.match(out.say, /^Let's check it together\. The answer is: Closed, because Person 2 closed it\./);
  assert.ok(!/right track|Correct|exactly right/.test(out.say));
  assert.equal(out.state!.asked, s.asked);
}

// "i want to go with topics one" (user's chat, 2027-01-02) picks the topic instead of summarising it.
{
  const { isTopicRequest, isExplicitTopicRequest } = await import("./topic-lesson");
  for (const m of ["i want to go with topics one", "topics 1", "topic one"]) assert.ok(isTopicRequest(m) && isExplicitTopicRequest(m), m);
  for (const m of ["list the topics", "summarize the topics"]) assert.equal(isExplicitTopicRequest(m), false, m);
}
