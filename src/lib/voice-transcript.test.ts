import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyTranscriptEvent } from "./voice-transcript.ts";

describe("applyTranscriptEvent", () => {
  it("pairs user and assistant by turnId", () => {
    let lines = applyTranscriptEvent([], {
      role: "user",
      text: "What do you mean by political map?",
      turnId: 1,
      pending: true,
    });
    lines = applyTranscriptEvent(lines, {
      role: "user",
      text: "What do you mean by political map?",
      turnId: 1,
      pending: false,
    });
    lines = applyTranscriptEvent(lines, {
      role: "assistant",
      text: "A political map shows boundaries.",
      turnId: 1,
    });
    assert.equal(lines.length, 2);
    assert.equal(lines[0].turnId, 1);
    assert.equal(lines[1].turnId, 1);
  });

  it("keeps a student upload preview on the user line across pending→commit", () => {
    let lines = applyTranscriptEvent([], {
      role: "user",
      text: "Please help me with this image.",
      turnId: 5,
      pending: true,
      userImageUrl: "blob:preview-1",
    });
    lines = applyTranscriptEvent(lines, {
      role: "user",
      text: "Please help me with this image.",
      turnId: 5,
      pending: false,
    });
    assert.equal(lines[0]?.userImageUrl, "blob:preview-1");
  });

  it("does not attach assistant to a different turn", () => {
    let lines = applyTranscriptEvent([], {
      role: "user",
      text: "What is my last question?",
      turnId: 2,
      pending: false,
    });
    lines = applyTranscriptEvent(lines, {
      role: "user",
      text: "I think it's simple.",
      turnId: 3,
      pending: false,
    });
    lines = applyTranscriptEvent(lines, {
      role: "assistant",
      text: "Your last question was political map.",
      turnId: 2,
    });
    assert.equal(lines.filter((l) => l.role === "assistant").length, 1);
    assert.equal(lines.find((l) => l.role === "assistant")?.turnId, 2);
    assert.equal(lines.filter((l) => l.role === "user").length, 2);
  });

  it("commits pending user when assistant text arrives with speech", () => {
    let lines = applyTranscriptEvent([], {
      role: "user",
      text: "What is my last question?",
      turnId: 2,
      pending: true,
    });
    lines = applyTranscriptEvent(lines, {
      role: "assistant",
      text: "Your last question was about maps.",
      turnId: 2,
    });
    assert.equal(lines.find((l) => l.role === "user")?.pending, false);
    assert.equal(lines.find((l) => l.role === "assistant")?.text, "Your last question was about maps.");
  });

  it("updates assistant text for the same turn as speech streams", () => {
    let lines = applyTranscriptEvent([], {
      role: "user",
      text: "What is photosynthesis?",
      turnId: 1,
      pending: false,
    });
    lines = applyTranscriptEvent(lines, {
      role: "assistant",
      text: "Photosynthesis makes food.",
      turnId: 1,
    });
    lines = applyTranscriptEvent(lines, {
      role: "assistant",
      text: "Photosynthesis makes food. Plants use sunlight.",
      turnId: 1,
    });
    assert.equal(lines.filter((l) => l.role === "assistant").length, 1);
    assert.equal(
      lines.find((l) => l.role === "assistant")?.text,
      "Photosynthesis makes food. Plants use sunlight.",
    );
  });

  it("does not shrink assistant text when a shorter partial arrives late", () => {
    let lines = applyTranscriptEvent([], {
      role: "user",
      text: "What is a square root?",
      turnId: 1,
      pending: false,
    });
    lines = applyTranscriptEvent(lines, {
      role: "assistant",
      text: "Want an example? Let's try 81.",
      turnId: 1,
    });
    lines = applyTranscriptEvent(lines, {
      role: "assistant",
      text: "Want an example? Let's",
      turnId: 1,
    });
    assert.equal(lines.find((l) => l.role === "assistant")?.text, "Want an example? Let's try 81.");
  });

  it("removes pending user on turn_cancelled", () => {
    let lines = applyTranscriptEvent([], {
      role: "user",
      text: "What is my last question?",
      turnId: 2,
      pending: true,
    });
    lines = applyTranscriptEvent(lines, { type: "turn_cancelled", turnId: 2 });
    assert.equal(lines.length, 0);
  });

  it("drops the first half's reply when the child goes on with the sentence", () => {
    let lines = applyTranscriptEvent([], { role: "user", text: "It is too hard.", turnId: 2 });
    lines = applyTranscriptEvent(lines, { role: "assistant", text: "No problem.", turnId: 2, formatted: true });
    lines = applyTranscriptEvent(lines, { type: "turn_replaced", turnId: 2 });
    assert.equal(lines.length, 0);
  });

  it("keeps each turn's figures on its own answer across later turns", () => {
    const fig1 = [{ url: "/a.png" }] as never;
    const fig2 = [{ url: "/b.png" }] as never;
    let lines = applyTranscriptEvent([], { role: "user", text: "Q1", turnId: 1, pending: true });
    // Figures land before the first spoken sentence.
    lines = applyTranscriptEvent(lines, { type: "related_images", turnId: 1, images: fig1 });
    lines = applyTranscriptEvent(lines, { role: "user", text: "Q1", turnId: 1, pending: false });
    lines = applyTranscriptEvent(lines, { role: "assistant", text: "A1", turnId: 1 });
    lines = applyTranscriptEvent(lines, { role: "assistant", text: "A1 longer", turnId: 1 });
    lines = applyTranscriptEvent(lines, { role: "user", text: "Q2", turnId: 2, pending: true });
    lines = applyTranscriptEvent(lines, { type: "related_images", turnId: 2, images: fig2 });
    lines = applyTranscriptEvent(lines, { role: "assistant", text: "A2", turnId: 2 });
    assert.deepEqual(
      lines.map((l) => `${l.turnId}:${l.role[0]}:${l.images?.[0]?.url ?? ""}`),
      ["1:u:", "1:a:/a.png", "2:u:", "2:a:/b.png"],
    );
  });

  it("drops a figures-only placeholder when its turn is cancelled", () => {
    let lines = applyTranscriptEvent([], { role: "user", text: "Q", turnId: 4, pending: true });
    lines = applyTranscriptEvent(lines, { type: "related_images", turnId: 4, images: [{ url: "/x.png" }] as never });
    lines = applyTranscriptEvent(lines, { type: "turn_cancelled", turnId: 4 });
    assert.equal(lines.length, 0);
  });

  it("merges related_images batches by URL on the same turn", () => {
    let lines = applyTranscriptEvent([], { role: "user", text: "Q", turnId: 1, pending: false });
    lines = applyTranscriptEvent(lines, {
      type: "related_images",
      turnId: 1,
      images: [{ url: "/a.png", caption: "early" }] as never,
    });
    lines = applyTranscriptEvent(lines, {
      type: "related_images",
      turnId: 1,
      images: [
        { url: "/a.png", caption: "final" },
        { url: "/b.png", caption: "extra" },
      ] as never,
    });
    lines = applyTranscriptEvent(lines, { role: "assistant", text: "Answer", turnId: 1 });
    const imgs = lines.find((l) => l.role === "assistant")?.images ?? [];
    assert.equal(imgs.length, 2);
    assert.equal(imgs.find((i) => i.url === "/a.png")?.caption, "final");
    assert.equal(imgs.find((i) => i.url === "/b.png")?.caption, "extra");
  });

  it("simulates delayed async ordering with stable turnIds", () => {
    let lines: ReturnType<typeof applyTranscriptEvent> extends infer T ? T : never = [];
    const events = [
      { role: "user", text: "Q1", turnId: 1, pending: true },
      { role: "user", text: "Q1", turnId: 1, pending: false },
      { role: "assistant", text: "A1", turnId: 1 },
      { role: "user", text: "Q2", turnId: 2, pending: true },
      { role: "user", text: "Q3", turnId: 3, pending: true },
      { role: "user", text: "Q2", turnId: 2, pending: false },
      { role: "assistant", text: "A2", turnId: 2 },
      { role: "user", text: "Q3", turnId: 3, pending: false },
      { role: "assistant", text: "A3", turnId: 3 },
    ] as const;
    for (const ev of events) lines = applyTranscriptEvent(lines, ev);
    assert.deepEqual(
      lines.map((l) => `${l.turnId}:${l.role[0]}`),
      ["1:u", "1:a", "2:u", "3:u", "2:a", "3:a"],
    );
  });

  it("acceptance: political map → recall → affirmation stay on their turns", () => {
    let lines: ReturnType<typeof applyTranscriptEvent> extends infer T ? T : never = [];
    const script = [
      { role: "user", text: "What do you mean by political map?", turnId: 1, pending: true },
      { role: "user", text: "What do you mean by political map?", turnId: 1, pending: false },
      { role: "assistant", text: "A political map shows boundaries.", turnId: 1 },
      { role: "user", text: "What is my last question?", turnId: 2, pending: true },
      { role: "user", text: "What is my last question?", turnId: 2, pending: false },
      { role: "assistant", text: 'Your last question was: "What do you mean by political map?"', turnId: 2 },
      { role: "user", text: "I think it's simple.", turnId: 3, pending: true },
      { role: "user", text: "I think it's simple.", turnId: 3, pending: false },
      { role: "assistant", text: "Glad that clicked — let's look at one more detail.", turnId: 3 },
    ] as const;
    for (const ev of script) lines = applyTranscriptEvent(lines, ev);
    assert.equal(lines.length, 6);
    assert.deepEqual(
      lines.map((l) => `${l.turnId}:${l.role[0]}`),
      ["1:u", "1:a", "2:u", "2:a", "3:u", "3:a"],
    );
  });
  it("keeps an interactive panel on its answer line through text updates", () => {
    const lesson = { visualization: { visualizationType: "quadrilateral-angle-sum" } } as never;
    let lines = applyTranscriptEvent([], { type: "math_lesson", turnId: 4, lesson });
    assert.equal(lines.length, 1);
    lines = applyTranscriptEvent(lines, { role: "assistant", text: "The angles add up to 360 degrees.", turnId: 4 });
    assert.equal(lines.length, 1);
    assert.equal(lines[0].mathLesson, lesson);
    lines = applyTranscriptEvent(lines, { type: "science_experiment", turnId: 9, experiment: undefined });
    assert.equal(lines.length, 1);
  });
  it("keeps the formatted maths answer over later spoken prose", () => {
    let lines = applyTranscriptEvent([], { role: "assistant", text: "So, 4 times 5 is 20.", turnId: 7 });
    lines = applyTranscriptEvent(lines, { role: "assistant", text: "**Formula:** P = 4 × s", turnId: 7, formatted: true });
    lines = applyTranscriptEvent(lines, { role: "assistant", text: "No worries. Perimeter equals 4 times the side. So, 4 times 5 is 20. Simple, right?", turnId: 7 });
    assert.equal(lines.length, 1);
    assert.equal(lines[0].text, "**Formula:** P = 4 × s");
  });
});
