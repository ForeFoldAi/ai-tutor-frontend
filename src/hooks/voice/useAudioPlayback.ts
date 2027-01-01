import { useCallback, useEffect, useRef } from "react";
import { unpackPcm } from "./useVoiceActivity";

/** Speakers and Bluetooth headsets that dozed off swallow the first moment of sound. */
const LEAD_IN_SEC = 0.2;
/** Audio that arrived while the output was waking up is still worth hearing for this long. */
const HOLD_MS = 3000;

export function useAudioPlayback() {
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const nextRef = useRef(0);
  /** Wall-clock time the last scheduled sample leaves the speaker. */
  const endsAtRef = useRef(0);
  const liveRef = useRef<AudioBufferSourceNode[]>([]);
  /** Chunks that came while the output was not running; played as soon as it is. */
  const heldRef = useRef<{ buf: ArrayBuffer; at: number }[]>([]);

  // Muting the gain was not enough: sources scheduled ahead of the interrupt
  // kept running, and the next play() restored gain to 1 — so the interrupted
  // answer became audible again, overlapping the new one. Stop the nodes.
  const stop = useCallback(() => {
    nextRef.current = 0;
    endsAtRef.current = 0;
    heldRef.current = [];
    for (const src of liveRef.current) {
      try {
        src.stop();
      } catch {
        /* already ended */
      }
    }
    liveRef.current = [];
  }, []);

  const schedule = useCallback((ac: AudioContext, buf: ArrayBuffer) => {
    const { samples, sampleRate } = unpackPcm(buf);
    const audio = ac.createBuffer(1, samples.length, sampleRate || 16000);
    const ch = audio.getChannelData(0);
    for (let i = 0; i < samples.length; i++) ch[i] = samples[i] / 32768;
    const src = ac.createBufferSource();
    src.buffer = audio;
    src.connect(gainRef.current!);
    const quiet = !nextRef.current || nextRef.current < ac.currentTime - 0.5;
    const startAt = quiet ? ac.currentTime + LEAD_IN_SEC : Math.max(ac.currentTime, nextRef.current);
    // On a whole sample, so that pieces of one sentence join without a gap.
    const at = Math.round(startAt * ac.sampleRate) / ac.sampleRate;
    src.start(at);
    nextRef.current = at + audio.duration;
    endsAtRef.current = Date.now() + (nextRef.current - ac.currentTime) * 1000;
    liveRef.current.push(src);
    src.onended = () => {
      liveRef.current = liveRef.current.filter((s) => s !== src);
    };
  }, []);

  const ensureCtx = useCallback(() => {
    if (!ctxRef.current) {
      // The voice's own rate: the browser would otherwise convert each piece alone and click at the joins.
      const ac = new AudioContext({ sampleRate: 16000 });
      ctxRef.current = ac;
      gainRef.current = ac.createGain();
      gainRef.current.connect(ac.destination);
      // Chrome switches the speaker off after a while of pure silence, and waking it cut off the
      // tutor's first words. A steady level far too small to hear keeps it on during the call.
      const awake = ac.createConstantSource();
      awake.offset.value = 0.0001;
      awake.connect(ac.destination);
      awake.start();
      // Desktop Chrome suspends output when the device changes (Bluetooth headset
      // switching to call mode, monitor sleep). Its clock freezes, queued audio never
      // ends, and resume() is held until the next click — so drop the queue rather
      // than leave the mic gated on audio nobody can hear.
      ac.addEventListener("statechange", () => {
        if (ac.state === "running") {
          const held = heldRef.current.filter((h) => Date.now() - h.at < HOLD_MS);
          heldRef.current = [];
          for (const h of held) schedule(ac, h.buf);
          return;
        }
        if (liveRef.current.length) stop();
        void ac.resume().catch(() => undefined);
      });
    }
    gainRef.current!.gain.value = 1;
    return ctxRef.current;
  }, [schedule, stop]);

  useEffect(
    () => () => {
      void ctxRef.current?.close().catch(() => undefined);
      ctxRef.current = null;
    },
    [],
  );

  /** Awaitable unlock for user-gesture call sites; never blocks on a held resume(). */
  const unlock = useCallback(async () => {
    const ac = ensureCtx();
    if (ac.state !== "running") {
      await Promise.race([
        ac.resume().catch(() => undefined),
        new Promise((r) => window.setTimeout(r, 500)),
      ]);
    }
    return ac;
  }, [ensureCtx]);

  /**
   * Scheduled tutor audio still to come out of the speaker. The server's end
   * marker and ai_stopped_speaking arrive when the last chunk is *sent*, which
   * with streaming TTS is seconds before it finishes *playing*. Wall clock, not
   * ac.currentTime: a suspended context's clock stops and would read "playing" forever.
   */
  const remainingMs = useCallback((): number => {
    if (!liveRef.current.length) return 0;
    return Math.max(0, endsAtRef.current - Date.now());
  }, []);

  const isPlaying = useCallback(() => remainingMs() > 0, [remainingMs]);

  const play = useCallback(
    async (buf: ArrayBuffer): Promise<boolean> => {
      const { samples, end } = unpackPcm(buf);
      if (end) return false;
      if (!samples.length) return false;
      const ac = ensureCtx();
      if (ac.state !== "running") {
        // Not scheduled into a stopped clock (stale audio after the next click), but not thrown
        // away either: this is usually the first sentence, arriving while the output wakes up.
        heldRef.current.push({ buf, at: Date.now() });
        void ac.resume().catch(() => undefined);
        return false;
      }
      schedule(ac, buf);
      return true;
    },
    [ensureCtx, schedule],
  );

  /** Resume after a gesture / tab focus; harmless when already running. */
  const resume = useCallback(() => {
    const ac = ctxRef.current;
    if (ac && ac.state !== "running") void ac.resume().catch(() => undefined);
  }, []);

  return { play, stop, unlock, resume, isPlaying, remainingMs };
};
