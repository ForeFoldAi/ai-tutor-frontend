/**
 * Plays a checked lesson scene one caption at a time.
 *
 * Controls: Play/Pause, Back/Next, Replay, speed, step dots, and the template's sliders.
 * Captions are filled from the same numbers the picture is drawn from, so words and picture
 * always agree. If the client-side check ever fails (it should not), the picture is hidden.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import type { Palette } from "@/components/math-lesson/design-tokens";
import { authFetch } from "@/api";
import { checkScene, computeValues, fillCaption, isClientComputed, type LessonScene, type LessonSceneSlider } from "./scene-math";
import { VIEW_H, VIEW_W } from "./scene-renderers";
import { SCENE_RENDERERS } from "./scene-registry";

const MOVE_MS = 1400; // how long one step's motion takes at 1x
const HOLD_MS = 2200; // how long Play waits on a finished step before the next one
const SPEEDS = [0.5, 1, 2] as const;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

const REBUILD_DEBOUNCE_MS = 350;

/**
 * Server-built ("live") scenes: after a slider settles, ask the server to rebuild and re-check the
 * scene with the new numbers. Until it answers, the old picture stays; if the check fails, the
 * slider snaps back to the last good numbers.
 */
function useLiveScene(scene: LessonScene, params: LessonScene["params"], onReject: (good: LessonScene["params"]) => void) {
  const [live, setLive] = useState<LessonScene>(scene);
  const [busy, setBusy] = useState(false);
  const good = useRef(scene.params);
  useEffect(() => {
    setLive(scene);
    good.current = scene.params;
  }, [scene]);
  useEffect(() => {
    if (!scene.live || params === good.current) return;
    let cancelled = false;
    const id = window.setTimeout(async () => {
      setBusy(true);
      try {
        const res = await authFetch("/auth/lesson-scene", {
          method: "POST",
          body: JSON.stringify({ template: scene.template, params, class_level: scene.classLevel ?? "" }),
        });
        const data = res.ok ? ((await res.json()) as { scene: LessonScene | null }) : { scene: null };
        if (cancelled) return;
        if (data.scene && data.scene.steps.length) {
          good.current = params;
          setLive({ ...data.scene, sliders: scene.sliders });
        } else {
          onReject(good.current);
        }
      } catch {
        if (!cancelled) onReject(good.current);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, REBUILD_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuild only when the numbers change
  }, [params, scene]);
  return { live, busy };
}

function sliderMax(sl: LessonSceneSlider, values: LessonScene["values"]) {
  if (sl.id === "apex") return Number(values.base);
  if (sl.id === "numerator" && values.denominator !== undefined) return Number(values.denominator);
  if (sl.id === "slant") return Math.min(sl.max, Number(values.base) - 1);
  return sl.max;
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function LessonScenePlayer({ scene, palette }: { scene: LessonScene; palette: Palette }) {
  const [params, setParams] = useState(scene.params);
  const [step, setStep] = useState(0);
  const [p, setP] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const reduced = usePrefersReducedMotion();
  const raf = useRef<number | null>(null);

  useEffect(() => {
    setParams(scene.params);
    setStep(0);
    setP(0);
    setPlaying(false);
  }, [scene]);

  const client = isClientComputed(scene.template);
  const { live, busy } = useLiveScene(scene, params, setParams);
  // New numbers can need more or fewer steps (a bigger number has more prime factors).
  const captions = client ? scene.steps : live.steps;
  const total = captions.length;
  useEffect(() => {
    setStep((s) => Math.min(s, total - 1));
  }, [total]);
  const values = useMemo(
    () => (isClientComputed(scene.template) ? computeValues(scene.template, params) : live.values),
    [scene.template, params, live.values],
  );
  const ok = useMemo(() => (isClientComputed(scene.template) ? checkScene(scene.template, values) : true), [scene.template, values]);
  const unit = String(scene.params.unit ?? "cm");

  // Animate the current step's motion; while playing, hold on the finished step, then move on.
  useEffect(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    if (reduced) {
      setP(1);
      if (!playing) return;
      const id = window.setTimeout(() => {
        if (step < total - 1) setStep((s) => s + 1);
        else setPlaying(false);
      }, HOLD_MS / speed);
      return () => window.clearTimeout(id);
    }
    const startP = p >= 1 ? 1 : p;
    const t0 = performance.now() - startP * (MOVE_MS / speed);
    const tick = (now: number) => {
      const moveT = Math.min(1, (now - t0) / (MOVE_MS / speed));
      setP(moveT);
      if (moveT < 1) {
        raf.current = requestAnimationFrame(tick);
        return;
      }
      if (!playing) return;
      const holdT = now - t0 - MOVE_MS / speed;
      if (holdT < HOLD_MS / speed) {
        raf.current = requestAnimationFrame(tick);
        return;
      }
      if (step < total - 1) {
        setP(0);
        setStep((s) => s + 1);
      } else {
        setPlaying(false);
      }
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart only when the step/play state changes
  }, [step, playing, speed, reduced, total]);

  const go = useCallback(
    (to: number, keepPlaying = false) => {
      const next = Math.max(0, Math.min(total - 1, to));
      setPlaying(keepPlaying);
      // Going back shows that step finished; going forward plays its motion.
      setP(next < step ? 1 : 0);
      setStep(next);
    },
    [step, total],
  );

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (step >= total - 1 && p >= 1) {
      setStep(0);
      setP(0);
    }
    setPlaying(true);
  };

  if (!ok) {
    return (
      <p className="text-sm" style={{ color: palette.muted }}>
        This picture could not be checked, so it is hidden. Use the textbook figure for this step.
      </p>
    );
  }

  const Renderer = SCENE_RENDERERS[scene.template];
  // Server captions may also carry {placeholders} (the formula template does); fill them the same way.
  const caption = fillCaption(captions[Math.min(step, total - 1)] ?? "", values);
  const big = scene.band === "early";
  const btn =
    "inline-flex items-center justify-center gap-1 rounded-lg border px-3 font-medium transition-colors hover:bg-black/5 active:scale-[0.98] disabled:opacity-40";
  const btnStyle = { borderColor: palette.gridLine, color: palette.text, minHeight: palette.touchMinPx || 40 };

  return (
    <div className="space-y-3" data-scene-template={scene.template} aria-busy={busy}>
      <div className="overflow-hidden rounded-xl border" style={{ borderColor: palette.gridLine, background: palette.background }}>
        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="mx-auto block w-full max-w-lg select-none" role="img" aria-label={caption}>
          <Renderer v={values} step={step} p={ease(p)} palette={palette} unit={unit} band={scene.band} />
        </svg>
      </div>

      <p
        aria-live="polite"
        className={big ? "min-h-[3.5rem] text-lg leading-relaxed" : "min-h-[3rem] text-base leading-relaxed"}
        style={{ color: palette.text }}
      >
        {caption}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} style={btnStyle} onClick={() => go(step - 1)} disabled={step === 0} aria-label="Back">
          <ChevronLeft className="h-4 w-4" aria-hidden /> Back
        </button>
        <button
          type="button"
          className={btn}
          style={{ ...btnStyle, background: palette.primary, color: "white", borderColor: palette.primary }}
          onClick={togglePlay}
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" className={btn} style={btnStyle} onClick={() => go(step + 1)} disabled={step >= total - 1} aria-label="Next">
          Next <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" className={btn} style={btnStyle} onClick={() => go(0, true)} aria-label="Replay from the start">
          <RotateCcw className="h-4 w-4" aria-hidden />
        </button>
        <div className="ml-auto flex items-center gap-1" role="group" aria-label="Speed">
          {SPEEDS.map((sp) => (
            <button
              key={sp}
              type="button"
              className="rounded-md px-2 py-1 text-xs"
              style={{
                color: sp === speed ? "white" : palette.muted,
                background: sp === speed ? palette.secondary : "transparent",
              }}
              onClick={() => setSpeed(sp)}
              aria-pressed={sp === speed}
            >
              {sp}×
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${total}`}>
        {captions.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => go(i)}
            aria-label={`Go to step ${i + 1}`}
            className="h-2.5 flex-1 rounded-full transition-colors"
            style={{ background: i <= step ? palette.primary : palette.gridLine }}
          />
        ))}
        <span className="ml-2 whitespace-nowrap text-xs" style={{ color: palette.muted }}>
          Step {step + 1} of {total}
        </span>
      </div>

      {scene.sliders.length ? (
        <div className="space-y-3 pt-1">
          <p className="text-sm font-medium" style={{ color: palette.text }}>
            Try it: move the slider and see what changes.
          </p>
          {scene.sliders.map((sl) => {
            const max = client ? sliderMax(sl, values) : sl.max;
            const val = Math.min(Number(params[sl.id] ?? sl.default), max);
            return (
              <label key={sl.id} className="flex items-center gap-3 text-sm" style={{ color: palette.text }}>
                <span className="w-32 shrink-0" style={{ color: palette.muted }}>{sl.label}</span>
                <Slider
                  min={sl.min}
                  max={max}
                  step={sl.step}
                  value={[val]}
                  onValueChange={([x]) => {
                    setPlaying(false);
                    setP(1);
                    // Explore scenes name the caption that talks about the slider: show it while moving.
                    if (typeof live.values.sliderStep === "number") setStep(live.values.sliderStep);
                    setParams((prev) => {
                      const nextP = { ...prev, [sl.id]: x };
                      if (!client) return nextP;
                      if (sl.id === "base" && Number(nextP.apex) > x) nextP.apex = x;
                      if (sl.id === "denominator" && Number(nextP.numerator) > x) nextP.numerator = x;
                      if (sl.id === "base" && Number(nextP.slant) >= x) nextP.slant = Math.max(1, x - 1);
                      return nextP;
                    });
                  }}
                  aria-label={sl.label}
                />
                <span className="min-w-8 text-right font-semibold tabular-nums">{val}</span>
              </label>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
