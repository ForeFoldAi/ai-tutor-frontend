/**
 * Decides, one mic frame at a time, whether speech heard over the tutor is the student cutting in.
 * A single word ("Stop.") must pass; the tutor's own voice leaking into the mic must not.
 */

/** Voiced speech needed — one syllable scores 130–260 ms on Silero, a tap or click about 32 ms. */
export const BARGE_MIN_VOICED_MS = 128;
/** The student must be this much louder than the tutor's leak into the mic. */
const ECHO_RATIO = 1.6;
/** Until the leak has been measured, only clearly loud speech may cut in... */
const UNMEASURED_RMS = 0.03;
/** ...after that a soft voice may too, if the leak is softer still. */
const MIN_STUDENT_RMS = 0.012;
const MEASURE_FRAMES = 3;
/** Below this the leak is too faint to be transcribed. */
const LEAK_RMS = 0.002;
/** After ~1.5 s of the tutor's voice the leak is known... */
const KNOWN_FRAMES = 6;
/** ...and a sudden sound this much louder is not it. */
const JUMP_RATIO = 8;

export class BargeGate {
  /** Loudness of the tutor's own voice in the mic; 0 until measured. */
  floor = 0;
  /** Loudest frame of the current voiced stretch: a word often ends in a quieter frame. */
  private peak = 0;
  private measured = 0;

  /** Loudness the student has to reach while the tutor is audible. */
  get bar(): number {
    return Math.max(this.measured < MEASURE_FRAMES ? UNMEASURED_RMS : MIN_STUDENT_RMS, this.floor * ECHO_RATIO);
  }

  reset(): void {
    this.floor = 0;
    this.measured = 0;
    this.peak = 0;
  }

  /** @returns true when the student is cutting in. */
  step(f: { voicedMs: number; rms: number; tutorPlaying: boolean }): boolean {
    if (!f.voicedMs) {
      this.peak = 0;
      // Silero is slow to recognise a child: their first loud frame was learned as the tutor's
      // leak, and nothing they said after it could be loud enough to cut in.
      const notLeak = this.measured >= KNOWN_FRAMES && f.rms > Math.max(MIN_STUDENT_RMS, this.floor * JUMP_RATIO);
      if (f.tutorPlaying && !notLeak) this.learn(f.rms);
      return false;
    }
    this.peak = Math.max(this.peak, f.rms);
    // In a gap between the tutor's sentences there is no leak to clear.
    if (f.tutorPlaying && this.peak < this.bar) {
      // Speech this quiet is the tutor's: it sets the level a real interruption has to beat.
      this.learn(f.rms);
      return false;
    }
    return f.voicedMs >= BARGE_MIN_VOICED_MS;
  }

  /**
   * Index of the first held frame that is the student's. The frames before it hold only the
   * tutor's leak, which was transcribed in front of the word ("…the goat ate all. Stop.").
   */
  firstStudentFrame(heldRms: number[]): number {
    const i = heldRms.findIndex((r) => r >= this.bar);
    if (i < 0) return 0;
    // A word can start softly at the end of the frame before; with no real leak that frame is harmless.
    return this.floor < LEAK_RMS ? Math.max(0, i - 2) : i;
  }

  private learn(rms: number): void {
    this.measured += 1;
    // Up fast, down slowly, so the tutor's pauses do not lower the bar for their next word.
    const k = rms > this.floor ? 0.5 : 0.05;
    this.floor = this.floor ? this.floor * (1 - k) + rms * k : rms;
  }
}
