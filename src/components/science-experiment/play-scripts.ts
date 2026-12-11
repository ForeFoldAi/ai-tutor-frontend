/** Guided "Play" tours for science labs: the moments worth seeing, in order. */
import type { ExperimentSpec } from "@/types/science-experiment";
import { canonicalizeExperimentType } from "@/types/science-experiment";
import type { PlayStep } from "@/components/interactive/guided-play";
import { sweepValues } from "@/components/interactive/guided-play";
import { deriveObservation } from "./experiment-utils";

function lensWords(u: number, f: number): string {
  if (Math.abs(u - f) < 0.5) return "Object at F: the rays leave parallel, so no image forms.";
  const v = (u * f) / (u - f);
  const m = Math.abs(v / u);
  if (v < 0) return `Object inside F: the image is virtual, upright and ${m.toFixed(1)}× bigger — a magnifying glass.`;
  if (Math.abs(m - 1) < 0.08) return `Object at 2F: a real, inverted image of the same size forms at 2F (${v.toFixed(0)} cm).`;
  return m < 1
    ? `Object beyond 2F: a real, inverted, smaller image forms ${v.toFixed(0)} cm behind the lens.`
    : `Object between F and 2F: the image is real, inverted and bigger (${m.toFixed(1)}×), far behind the lens.`;
}

function opticsSteps(values: Record<string, number>): PlayStep[] {
  const setup = Math.round(values.setup ?? values.mode ?? 0);
  if (setup === 2) {
    const f = values.focal_length ?? 10;
    const us = [Math.min(60, 4.5 * f), 2 * f, 1.4 * f, 0.6 * f].map((u) => Math.round(u));
    return us.map((u) => ({ values: { setup: 2, focal_length: f, object_distance: u }, say: lensWords(u, f) }));
  }
  const ang = [15, 40, 70];
  if (setup === 1) {
    return ang.map((i) => {
      const r = (Math.asin(Math.sin((i * Math.PI) / 180) / 1.5) * 180) / Math.PI;
      return {
        values: { setup: 1, angle: i },
        say: `Light enters glass at ${i}° and bends toward the normal to ${r.toFixed(0)}° — it slows down in glass.`,
      };
    });
  }
  return ang.map((i) => ({
    values: { setup: 0, angle: i },
    say: `The ray hits the mirror at ${i}° and bounces off at ${i}°: angle of incidence = angle of reflection.`,
  }));
}

const SCRIPTS: Record<string, (v: Record<string, number>) => PlayStep[]> = {
  "light-optics-bench": opticsSteps,
  "states-of-matter-lab": () => [
    { values: { temperature: -18 }, say: "Cold: particles are packed in a pattern and only vibrate in place — a solid." },
    { values: { temperature: 50 }, say: "Warmer: particles get more energy and slide past each other — a liquid." },
    { values: { temperature: 118 }, say: "Hot: particles move fast and spread out to fill the box — a gas." },
  ],
  "circuit-builder": () => [
    { values: { switch: 0, voltage: 6, resistance: 6 }, say: "Switch off: the circuit is broken, so no current flows and the bulb stays dark." },
    { values: { switch: 1, voltage: 6, resistance: 6 }, say: "Switch on: the loop is complete — current flows (I = V ÷ R = 1 A) and the bulb lights." },
    { values: { switch: 1, voltage: 12, resistance: 6 }, say: "Double the voltage: twice the current flows, so the bulb glows brighter." },
    { values: { switch: 1, voltage: 12, resistance: 18 }, say: "More resistance: current drops to about 0.7 A and the bulb dims." },
  ],
  "force-pressure-lab": () => [
    { values: { force: 60, area: 400 }, say: "A 60 N push spread over a big area: low pressure, the block barely presses in." },
    { values: { force: 60, area: 60 }, say: "Same force on a small area: much higher pressure — it sinks deeper (why knives are sharp)." },
    { values: { force: 180, area: 60 }, say: "Triple the force on that small area: pressure triples too. Pressure = Force ÷ Area." },
  ],
  "friction-lab": () => [
    { values: { roughness: 0, speed: 3 }, say: "Smooth glass: very little friction, so the block slides a long way." },
    { values: { roughness: 5, speed: 3 }, say: "Rougher surface, same push: more friction, it stops much sooner." },
    { values: { roughness: 10, speed: 3 }, say: "Sandpaper: the bumps lock together and the block stops almost at once." },
  ],
  "electromagnet-lab": () => [
    { values: { turns: 25, cells: 1 }, say: "25 turns and one cell: a weak electromagnet that picks up a couple of pins." },
    { values: { turns: 100, cells: 1 }, say: "Four times the turns, same cell: the magnet is four times stronger." },
    { values: { turns: 100, cells: 2 }, say: "Add a second cell for more current: stronger again." },
  ],
  "liquid-pressure-lab": () => [
    { values: { height: 10 }, say: "A short column of water: low pressure, the balloon bulges a little." },
    { values: { height: 30 }, say: "Three times the height: three times the pressure, a bigger bulge." },
    { values: { height: 60 }, say: "A tall column: the most pressure at the bottom. Height matters, not width." },
  ],
  "sound-wave-lab": () => [
    { values: { frequency: 200, amplitude: 40 }, say: "Low frequency: waves are far apart — a low-pitched sound." },
    { values: { frequency: 700, amplitude: 40 }, say: "High frequency: waves bunch up — a high-pitched sound." },
    { values: { frequency: 700, amplitude: 95 }, say: "Bigger amplitude: taller waves — the same note, but louder." },
  ],
  "magnet-field-visualizer": () => [
    { values: { strength: 90, distance: 1 }, say: "Close to a strong magnet: every compass needle snaps to the field lines." },
    { values: { strength: 90, distance: 6 }, say: "Move away: the field gets much weaker with distance." },
    { values: { strength: 30, distance: 2 }, say: "A weaker magnet: the field is weaker even close by." },
  ],
  "solar-system-3d": () => [
    { values: { speed: 2 }, say: "Planets travel around the Sun on their orbits; inner planets go round faster." },
    { values: { speed: 8 }, say: "Speeded up: Earth completes a year while Mars is only halfway round." },
  ],
};

/** Steps for this lab; a generic sweep of its main control when there is no script. */
export function scienceSteps(spec: ExperimentSpec, values: Record<string, number>): PlayStep[] {
  const type = canonicalizeExperimentType(spec.experimentType);
  const script = SCRIPTS[type];
  if (script) return script(values);
  const slider = (spec.sliders ?? []).find((s) => !s.choices?.length && (s.max ?? 0) > (s.min ?? 0));
  if (!slider) return [];
  return sweepValues(Number(slider.min ?? 0), Number(slider.max ?? 100), 3).map((v) => {
    const next = { ...values, [slider.id]: v };
    const obs = deriveObservation(spec.experimentType, "realWorld", next, { ...spec, expectedObservation: undefined });
    return {
      values: { [slider.id]: v },
      say: obs || `${slider.label} at ${v}${slider.unit ? ` ${slider.unit}` : ""} — watch what changes.`,
    };
  });
}

export function discreteKeysFor(spec: ExperimentSpec): string[] {
  return (spec.sliders ?? []).filter((s) => (s.choices?.length ?? 0) > 1).map((s) => s.id);
}
