/**
 * Guided play for interactive explanations (science labs + maths panels).
 *
 * "Play" is a short tour, not a blinking class: it moves the model through 3–5 meaningful
 * moments (e.g. a lens with the object far away → at 2F → inside F), tweening the values
 * between moments so the student watches the change happen, with one sentence per moment
 * saying what to notice. While playing, `phase` (seconds) drives continuous motion in the
 * drawing — light pulses along rays, particles moving, current flowing, planets orbiting.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRegisterGuidedPlayHeader, useGuidedPlayHeaderSlot } from "./guided-play-slot";

export interface PlayStep {
  /** Values to reach at this moment (unlisted ids keep their current value). */
  values: Record<string, number>;
  /** What to notice — one short sentence for a Class 6–10 student. */
  say: string;
  /**
   * The same sentence worked out from the values on screen. A caption fixed when the panel
   * opened went stale once the student moved another slider ("Land on = 24" beside 20 + 5 = 25).
   */
  sayLive?: (values: Record<string, number>) => string;
  /** Pause on this moment after the motion finishes (ms). */
  holdMs?: number;
}

export interface GuidedPlayer {
  playing: boolean;
  /** The tour ran to the end; the last moment and its sentence stay on screen. */
  done: boolean;
  paused: boolean;
  /** -1 when idle. */
  stepIndex: number;
  caption: string;
  /** Seconds since play started (keeps running while playing, frozen when paused). */
  phase: number;
  start: () => void;
  togglePause: () => void;
  stop: () => void;
  goTo: (i: number) => void;
}

const TWEEN_MS = 1200;
const HOLD_MS = 2600;

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function captionFor(step: PlayStep | undefined, values: Record<string, number>): string {
  if (!step) return "";
  try {
    return step.sayLive?.(values) || step.say;
  } catch {
    return step.say;
  }
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function useGuidedPlay({
  steps,
  values,
  setValues,
  discreteKeys = [],
}: {
  steps: PlayStep[];
  values: Record<string, number>;
  setValues: (next: Record<string, number>) => void;
  /** Ids that jump instead of tweening (setup choices, switches, stages). */
  discreteKeys?: string[];
}): GuidedPlayer {
  const [stepIndex, setStepIndex] = useState(-1);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const [phase, setPhase] = useState(0);
  const raf = useRef<number | null>(null);
  const seg = useRef<{ i: number; t0: number; from: Record<string, number> } | null>(null);
  const clock = useRef<{ t0: number; pausedAt: number | null; pausedTotal: number }>({
    t0: 0,
    pausedAt: null,
    pausedTotal: 0,
  });
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const discrete = useRef(new Set(discreteKeys));
  discrete.current = new Set(discreteKeys);

  const cancel = () => {
    if (raf.current != null) cancelAnimationFrame(raf.current);
    raf.current = null;
  };

  const beginStep = useCallback((i: number, now: number) => {
    const target = stepsRef.current[i];
    if (!target) return;
    const from = { ...valuesRef.current };
    // Discrete controls switch at the start of the step.
    const jumped: Record<string, number> = { ...from };
    for (const [k, v] of Object.entries(target.values)) if (discrete.current.has(k)) jumped[k] = v;
    seg.current = { i, t0: now, from: jumped };
    setValues(jumped);
    setStepIndex(i);
  }, [setValues]);

  const tick = useCallback(
    (now: number) => {
      const c = clock.current;
      if (c.pausedAt != null) return;
      setPhase((now - c.t0 - c.pausedTotal) / 1000);
      const s = seg.current;
      const list = stepsRef.current;
      if (s && list[s.i]) {
        const reduced = prefersReducedMotion();
        const tweenMs = reduced ? 0 : TWEEN_MS;
        const elapsed = now - s.t0;
        const t = tweenMs === 0 ? 1 : Math.min(1, elapsed / tweenMs);
        const target = list[s.i].values;
        const next: Record<string, number> = { ...valuesRef.current };
        for (const [k, v] of Object.entries(target)) {
          const a = s.from[k] ?? v;
          next[k] = discrete.current.has(k) ? v : a + (v - a) * ease(t);
        }
        setValues(next);
        const hold = list[s.i].holdMs ?? HOLD_MS;
        if (elapsed >= tweenMs + hold) {
          if (s.i + 1 < list.length) beginStep(s.i + 1, now);
          else {
            // Finished: keep the last moment and its sentence on screen; Play becomes Replay.
            seg.current = null;
            cancel();
            setStepIndex(list.length - 1);
            setDone(true);
            return;
          }
        }
      }
      raf.current = requestAnimationFrame(tick);
    },
    [beginStep, setValues],
  );

  const start = useCallback(() => {
    cancel();
    const now = performance.now();
    clock.current = { t0: now, pausedAt: null, pausedTotal: 0 };
    setPaused(false);
    setDone(false);
    setPhase(0);
    beginStep(0, now);
    raf.current = requestAnimationFrame(tick);
  }, [beginStep, tick]);

  const togglePause = useCallback(() => {
    const c = clock.current;
    const now = performance.now();
    if (c.pausedAt == null) {
      c.pausedAt = now;
      cancel();
      setPaused(true);
    } else {
      const gap = now - c.pausedAt;
      c.pausedTotal += gap;
      c.pausedAt = null;
      if (seg.current) seg.current.t0 += gap;
      setPaused(false);
      raf.current = requestAnimationFrame(tick);
    }
  }, [tick]);

  const stop = useCallback(() => {
    cancel();
    seg.current = null;
    clock.current.pausedAt = null;
    setPaused(false);
    setDone(false);
    setStepIndex(-1);
    setPhase(0);
  }, []);

  const goTo = useCallback(
    (i: number) => {
      const now = performance.now();
      if (raf.current == null && stepIndex < 0) {
        clock.current = { t0: now, pausedAt: null, pausedTotal: 0 };
      }
      clock.current.pausedAt = null;
      setPaused(false);
      setDone(false);
      cancel();
      beginStep(i, now);
      raf.current = requestAnimationFrame(tick);
    },
    [beginStep, stepIndex, tick],
  );

  useEffect(() => () => cancel(), []);

  const playing = stepIndex >= 0 && !done;
  return {
    playing,
    done,
    paused,
    stepIndex,
    caption: stepIndex >= 0 ? captionFor(steps[stepIndex], values) : "",
    phase,
    start,
    togglePause,
    stop,
    goTo,
  };
}

function PlayWalkthroughButton({
  player,
  accent,
  compact = false,
}: {
  player: GuidedPlayer;
  accent: string;
  compact?: boolean;
}) {
  const { playing, paused, done } = player;
  return (
    <button
      type="button"
      onClick={playing ? player.togglePause : player.start}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full text-sm font-semibold text-white shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        compact ? "h-8 px-3" : "h-10 px-4 gap-2",
      )}
      style={{ background: accent }}
      aria-label={
        done ? "Replay the walkthrough" : !playing ? "Play the walkthrough" : paused ? "Resume" : "Pause"
      }
    >
      {done ? (
        <RotateCcw className="h-3.5 w-3.5" />
      ) : !playing || paused ? (
        <Play className="h-3.5 w-3.5" />
      ) : (
        <Pause className="h-3.5 w-3.5" />
      )}
      {done ? "Replay" : !playing ? "Play" : paused ? "Resume" : "Pause"}
    </button>
  );
}

/** Play / pause / replay, step dots, and the sentence for the current moment. */
export function GuidedPlayBar({
  player,
  steps,
  accent,
  idleHint,
  className,
}: {
  player: GuidedPlayer;
  steps: PlayStep[];
  accent: string;
  /** Shown before play starts: what the tour will show. */
  idleHint?: string;
  className?: string;
}) {
  const headerSlot = useGuidedPlayHeaderSlot();
  const { playing, paused, stepIndex, done } = player;
  const shown = playing || done;

  // Only re-register when play state / accent changes — not when rAF recreates
  // start/togglePause identities (that was clearing the header every frame).
  useRegisterGuidedPlayHeader(
    headerSlot && steps.length
      ? (
          <div className="flex items-center gap-1.5">
            <PlayWalkthroughButton player={player} accent={accent} compact />
            {playing ? (
              <button
                type="button"
                onClick={player.start}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2"
                aria-label="Replay from the start"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        )
      : null,
    [Boolean(headerSlot), steps.length, playing, paused, done, accent],
  );

  if (!steps.length) return null;

  return (
    <div
      className={cn("rounded-xl border px-3 py-2 sm:px-3.5", className)}
      style={{ borderColor: `${accent}44`, background: `${accent}0a` }}
      data-testid="guided-play"
    >
      {!headerSlot ? (
        <div className="flex items-center gap-3">
          <PlayWalkthroughButton player={player} accent={accent} />
          <div className="flex min-w-0 flex-1 items-center gap-1.5" role="group" aria-label="Walkthrough steps">
            {steps.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => player.goTo(i)}
                aria-label={`Step ${i + 1}: ${s.say}`}
                aria-current={i === stepIndex ? "step" : undefined}
                className="h-2 flex-1 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2"
                style={{ background: i <= stepIndex ? accent : `${accent}33`, maxWidth: 72 }}
              />
            ))}
          </div>
          {playing ? (
            <button
              type="button"
              onClick={player.start}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2"
              aria-label="Replay from the start"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-1.5" role="group" aria-label="Walkthrough steps">
          {steps.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => player.goTo(i)}
              aria-label={`Step ${i + 1}: ${s.say}`}
              aria-current={i === stepIndex ? "step" : undefined}
              className="h-1.5 flex-1 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2"
              style={{ background: i <= stepIndex ? accent : `${accent}33`, maxWidth: 56 }}
            />
          ))}
        </div>
      )}
      <p className={cn("text-sm leading-snug", headerSlot ? "mt-1.5 min-h-0" : "mt-2 min-h-[2.5rem]")} aria-live="polite">
        {shown ? (
          <>
            <span className="font-semibold" style={{ color: accent }}>
              {done ? "Last step. " : `Step ${stepIndex + 1} of ${steps.length}. `}
            </span>
            {player.caption}
            {done ? <span className="opacity-75"> Now move the controls yourself.</span> : null}
          </>
        ) : (
          <span className="opacity-80 text-xs sm:text-sm">
            {idleHint ?? "Press Play to watch it change step by step, then try the controls yourself."}
          </span>
        )}
      </p>
    </div>
  );
}

/** Evenly spaced values over a slider's range (for a generic sweep). */
export function sweepValues(min: number, max: number, n = 3): number[] {
  if (n <= 1 || max <= min) return [min];
  return Array.from({ length: n }, (_, i) => Math.round((min + ((max - min) * i) / (n - 1)) * 100) / 100);
}
