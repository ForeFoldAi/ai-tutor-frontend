/** Run: npx tsx src/lib/voice-barge-gate.test.ts */
import assert from "node:assert/strict";
import { BargeGate } from "./voice-barge-gate.ts";

const run = (frames: [voicedMs: number, rms: number][], tutorPlaying = true) => {
  const g = new BargeGate();
  return frames.map(([voicedMs, rms]) => g.step({ voicedMs, rms, tutorPlaying })).indexOf(true);
};
// One word on headphones, and one whose voiced time only adds up in its quiet last frame.
assert.equal(run([[0, 0.001], [160, 0.08]]), 1);
assert.equal(run([[0, 0.001], [96, 0.08], [160, 0.012]]), 2);
// The tutor's own voice leaking in, from the first frame on, never cuts the tutor off...
assert.equal(run([[200, 0.012], [450, 0.016], [0, 0.002], [200, 0.017], [450, 0.019]]), -1);
// ...and the student still can, over that leak.
assert.equal(run([[200, 0.012], [450, 0.016], [600, 0.07]]), 2);
// A tap is too short; a gap between the tutor's sentences needs no loudness.
assert.equal(run([[32, 0.2], [0, 0.001]]), -1);
assert.equal(run([[160, 0.01]], false), 0);
// A soft voice gets through once the mic is known to be clean.
assert.equal(run([[0, 0.001], [0, 0.001], [0, 0.001], [160, 0.018]]), 3);
{
  const leaky = new BargeGate();
  for (const rms of [0.012, 0.014, 0.013, 0.015]) leaky.step({ voicedMs: 200, rms, tutorPlaying: true });
  assert.equal(leaky.firstStudentFrame([0.012, 0.014, 0.013, 0.015, 0.07, 0.02]), 4, "tutor leak is not resent");
  const clean = new BargeGate();
  for (let i = 0; i < 4; i++) clean.step({ voicedMs: 0, rms: 0.001, tutorPlaying: true });
  assert.equal(clean.firstStudentFrame([0.001, 0.001, 0.001, 0.001, 0.07]), 2);
}
// A child's first loud frame, not yet recognised as voice, is not learned as the tutor's leak...
assert.equal(run([...Array(8).fill([0, 0.001]), [0, 0.13], [0, 0.12], [160, 0.11]] as [number, number][]), 10);
// ...but a leak that is there from the start is.
assert.equal(run([[0, 0.02], [0, 0.03], [160, 0.03], [300, 0.03]]), -1);
console.log("voice-barge-gate tests passed");
