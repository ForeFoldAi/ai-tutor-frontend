/** Guided "Play" tours for maths panels. */
import type { VisualizationSpec } from "@/types/math-lesson";
import type { PlayStep } from "@/components/interactive/guided-play";
import { sweepValues } from "@/components/interactive/guided-play";
import { buildVariableMap, evaluateFormula, formatCalcValue } from "./formula-utils";

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function pythagorasSteps(spec: VisualizationSpec, values: Record<string, number>): PlayStep[] {
  const a = Math.round(values.a ?? 3);
  const b = Math.round(values.b ?? 4);
  const c2 = a * a + b * b;
  const c = Math.sqrt(c2);
  const cTxt = Number.isInteger(c) ? String(c) : `√${c2} ≈ ${c.toFixed(2)}`;
  const maxB = Number((spec.sliders ?? []).find((s) => s.id === "b")?.max ?? 10);
  const other = a === 3 && b === 4 ? (maxB >= 12 ? [5, 12] : [6, 8]) : [3, 4];
  const oc = Math.sqrt(other[0] ** 2 + other[1] ** 2);
  return [
    { values: { a, b, __stage: 1 }, say: `The square on side a holds ${a} × ${a} = ${a * a} unit squares. Watch them fill in.`, holdMs: 2200 + a * a * 25 },
    { values: { a, b, __stage: 2 }, say: `The square on side b holds ${b} × ${b} = ${b * b} unit squares.`, holdMs: 2200 + b * b * 25 },
    {
      values: { a, b, __stage: 3 },
      say: `Pour both into the square on the longest side c: ${a * a} + ${b * b} = ${c2} squares fill it exactly, so c = ${cTxt}.`,
      holdMs: 4200,
    },
    {
      values: { a: other[0], b: other[1], __stage: 3 },
      say: `It works for every right triangle: ${other[0]}² + ${other[1]}² = ${other[0] ** 2 + other[1] ** 2} = ${fmt(oc)}².`,
      holdMs: 3600,
    },
  ];
}

/**
 * Show the jump the panel opened on (start → start + jump), not a sweep of "Start at" to its
 * maximum: the sweep left a student asked about 4 + 5 + 6 looking at 20 + 5.
 */
function numberLineSteps(spec: VisualizationSpec, values: Record<string, number>): PlayStep[] {
  const ids = new Set((spec.sliders ?? []).map((s) => s.id));
  // number-line: start/jump · integer-line: pos/move
  const startKey = ids.has("start") ? "start" : ids.has("pos") ? "pos" : "";
  const jumpKey = ids.has("jump") ? "jump" : ids.has("move") ? "move" : "";
  if (!startKey || !jumpKey) return [];
  const start = Math.round(values[startKey] ?? 0);
  const jump = Math.round(values[jumpKey] ?? 0);
  if (!jump) return [];
  const dir = (j: number) => (j >= 0 ? "right (adding)" : "left (subtracting)");
  const land = (v: Record<string, number>) =>
    Math.round(v[startKey] ?? start) + Math.round(v[jumpKey] ?? jump);
  return [
    {
      values: { [startKey]: start, [jumpKey]: 0 },
      say: `Start at the blue dot on ${start}.`,
      sayLive: (v) => `Start at the blue dot on ${Math.round(v[startKey] ?? start)}.`,
      holdMs: 1800,
    },
    {
      values: { [startKey]: start, [jumpKey]: jump },
      say: `Jump ${Math.abs(jump)} steps ${dir(jump)} and land on ${start + jump}.`,
      sayLive: (v) => {
        const j = Math.round(v[jumpKey] ?? jump);
        return `Jump ${Math.abs(j)} steps ${dir(j)} and land on ${land(v)}.`;
      },
      holdMs: 3200,
    },
  ];
}

const SCRIPTS: Record<string, (spec: VisualizationSpec, v: Record<string, number>) => PlayStep[]> = {
  pythagoras: pythagorasSteps,
  "number-line": numberLineSteps,
  "integer-line": numberLineSteps,
};

export function mathSteps(spec: VisualizationSpec, values: Record<string, number>): PlayStep[] {
  const type = (spec.visualizationType ?? "").toLowerCase();
  if (SCRIPTS[type]) {
    const scripted = SCRIPTS[type](spec, values);
    if (scripted.length) return scripted;
  }
  const slider = (spec.sliders ?? []).find((s) => Number(s.max ?? 0) > Number(s.min ?? 0));
  if (!slider) return [];
  const calc = (spec.liveCalculations ?? [])[0];
  const lo = Number(slider.min ?? 0);
  const hi = Math.min(Number(slider.max ?? 10), lo + 40 * Number(slider.step ?? 1));
  return sweepValues(lo, hi, 3).map((raw) => {
    const step = Number(slider.step ?? 1) || 1;
    const v = Math.round(raw / step) * step;
    const next = { ...values, [slider.id]: v };
    const sayFor = (vals: Record<string, number>) => {
      const shown = vals[slider.id] ?? v;
      if (calc) {
        const out = evaluateFormula(calc.formula, buildVariableMap(vals, {}));
        if (out != null && Number.isFinite(out)) {
          return `${slider.label} = ${fmt(shown)}, so ${calc.label} = ${formatCalcValue(out, calc.unit)}.`;
        }
      }
      return `${slider.label} = ${fmt(shown)} — watch how the picture changes.`;
    };
    // Live for the other sliders only; the swept one reads its target, not a mid-tween 6.37.
    return { values: { [slider.id]: v }, say: sayFor(next), sayLive: (vals) => sayFor({ ...vals, [slider.id]: v }) };
  });
}
