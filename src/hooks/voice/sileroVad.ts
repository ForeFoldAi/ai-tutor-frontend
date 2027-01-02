const WINDOW = 512;
const STATE_LEN = 2 * 1 * 128;
/**
 * Silero v5 wants the 64 samples before each window in front of it. Without them it scored a child's
 * "Stop!" and "Six." as silence (0% voiced; 100% and 71% with them, 2027-01-01).
 */
const CONTEXT = 64;
/** Its memory goes stale in silence: a lone "Six." after 5 s of thinking scored 0. Cleared every ~0.5 s of quiet: missed words 14 of 56 → 0. */
const QUIET_WINDOWS = 16;
const START_P = 0.5;
const END_P = 0.35;
const SR = 16000;
const MODEL_ID = "onnx-community/silero-vad";

export type VadEvent = "start" | "stop" | "speech" | "silence";
type Infer = (frame: Float32Array, state: Float32Array) => Promise<{ p: number; state: Float32Array }>;

/** A failed load is retried, but not on every 256 ms mic frame. */
const RETRY_AFTER_MS = 15_000;

let loaded: Promise<Infer> | null = null;
let failedAt = 0;

async function loadSilero(): Promise<Infer> {
  if (!loaded) {
    if (Date.now() - failedAt < RETRY_AFTER_MS) throw new Error("silero-vad unavailable");
    loaded = (async () => {
      const { AutoModel, Tensor, env } = await import("@huggingface/transformers");
      // Served by the app (public/vad): huggingface.co and cdn.jsdelivr.net are often
      // blocked on school/office desktops. The hub stays as a fallback for the model.
      const base = import.meta.env.BASE_URL || "/";
      env.allowLocalModels = true;
      env.allowRemoteModels = true;
      env.localModelPath = `${base}vad/models/`;
      // Production only: the Vite dev server refuses dynamic imports of public/ files.
      if (!import.meta.env.DEV && env.backends.onnx.wasm) {
        env.backends.onnx.wasm.wasmPaths = `${base}vad/ort/`;
      }
      const model = await AutoModel.from_pretrained(MODEL_ID, {
        config: { model_type: "custom" } as never,
        dtype: "fp32",
      });
      const sr = new Tensor("int64", BigInt64Array.from([BigInt(SR)]), []);
      return async (frame, state) => {
        const input = new Tensor("float32", frame, [1, frame.length]);
        const st = new Tensor("float32", state, [2, 1, 128]);
        const out = await model({ input, state: st, sr });
        const p = Number(out.output.data[0]);
        const next = new Float32Array(STATE_LEN);
        next.set(out.stateN.data as ArrayLike<number>);
        input.dispose();
        st.dispose();
        out.output.dispose();
        out.stateN.dispose();
        return { p, state: next };
      };
    })();
    loaded.catch((err) => {
      console.warn("[VAD] silero load failed — barge-in falls back to loudness", err);
      loaded = null;
      failedAt = Date.now();
    });
  }
  return loaded;
}

export class SileroVad {
  private leftover = new Float32Array(0);
  private context = new Float32Array(CONTEXT);
  private quiet = 0;
  private room = 0;
  private state = new Float32Array(STATE_LEN);
  private speaking = false;
  private lastVoiceAt = 0;
  private voicedFrames = 0;
  private infer: Infer | null = null;

  constructor(private readonly hangMs = 280) {}

  /** Frames above the start threshold in the current segment — hang frames don't count. */
  get voicedMs(): number {
    return this.speaking ? (this.voicedFrames * WINDOW * 1000) / SR : 0;
  }

  /** False until the model has loaded — voicedMs is meaningless before then. */
  get available(): boolean {
    return this.infer !== null;
  }

  async ready(): Promise<void> {
    this.infer = await loadSilero();
  }

  async push(samples: Int16Array, now = Date.now()): Promise<VadEvent[]> {
    if (!this.infer) this.infer = await loadSilero();
    const f32 = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) f32[i] = samples[i] / 32768;
    const merged = new Float32Array(this.leftover.length + f32.length);
    merged.set(this.leftover);
    merged.set(f32, this.leftover.length);
    const events: VadEvent[] = [];
    let o = 0;
    while (o + WINDOW <= merged.length) {
      const frame = new Float32Array(CONTEXT + WINDOW);
      frame.set(this.context);
      frame.set(merged.subarray(o, o + WINDOW), CONTEXT);
      this.context = frame.slice(WINDOW);
      const { p, state } = await this.infer(frame, this.state);
      this.quiet = p < END_P ? this.quiet + 1 : 0;
      // Never on a window louder than the room before it: that is the "s" of "Six", and the word was lost.
      const rms = Math.sqrt(frame.reduce((a, x) => a + x * x, 0) / frame.length);
      const stale = this.quiet >= QUIET_WINDOWS && rms <= this.room * 1.5 + 1e-4;
      this.room = this.room * 0.8 + rms * 0.2;
      if (stale) this.quiet = 0;
      this.state = stale ? new Float32Array(STATE_LEN) : new Float32Array(state);
      events.push(this.step(p, now));
      o += WINDOW;
    }
    this.leftover = new Float32Array(merged.length - o);
    this.leftover.set(merged.subarray(o));
    if (!events.length) return [this.speaking ? "speech" : "silence"];
    return events;
  }

  reset(): void {
    this.leftover = new Float32Array(0);
    this.context = new Float32Array(CONTEXT);
    this.state = new Float32Array(STATE_LEN);
    this.speaking = false;
    this.lastVoiceAt = 0;
    this.voicedFrames = 0;
  }

  private step(p: number, now: number): VadEvent {
    if (p >= START_P) {
      const started = !this.speaking;
      this.voicedFrames = started ? 1 : this.voicedFrames + 1;
      this.speaking = true;
      this.lastVoiceAt = now;
      return started ? "start" : "speech";
    }
    if (this.speaking) {
      if (p >= END_P) this.lastVoiceAt = now;
      if (now - this.lastVoiceAt >= this.hangMs) {
        this.speaking = false;
        return "stop";
      }
      return "speech";
    }
    return "silence";
  }
}
