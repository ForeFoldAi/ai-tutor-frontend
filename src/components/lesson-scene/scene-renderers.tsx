/**
 * Lesson scene pictures. Each renderer draws ONE template from its checked values.
 * `step` is the caption the student is on; `p` (0..1) is how far that step's motion has played.
 * Everything is drawn from numbers: no hand-placed shapes, so the picture cannot drift from the maths.
 */
import type { ReactNode } from "react";
import type { Palette } from "@/components/math-lesson/design-tokens";
import { SIGNATURE } from "@/components/math-lesson/design-tokens";
import { fmt, type SceneTemplate, type SceneValues } from "./scene-math";

export const VIEW_W = 400;
export const VIEW_H = 260;

export type RendererProps = {
  v: SceneValues;
  step: number;
  p: number;
  palette: Palette;
  unit: string;
  /** early = Classes 1-3: words, not symbols. */
  band?: "early" | "middle" | "upper";
};

export const n = (v: SceneValues, k: string) => Number(v[k]);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const pts = (list: [number, number][]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
/** How much of a step's motion is visible: 1 for earlier steps, p for the current one, 0 for later ones. */
export const reveal = (step: number, at: number, p: number) => (step > at ? 1 : step === at ? p : 0);

export function Label({ x, y, children, color, size = 13, anchor = "middle", weight = 500 }: {
  x: number; y: number; children: ReactNode; color: string; size?: number; anchor?: "start" | "middle" | "end"; weight?: number;
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight={weight} fill={color} style={{ paintOrder: "stroke" }} stroke="white" strokeWidth={3}>
      {children}
    </text>
  );
}

/** Fit a w x h (units) shape into the stage, leaving room for labels. */
export function fit(w: number, h: number, padX = 50, padY = 40) {
  const s = Math.min((VIEW_W - 2 * padX) / w, (VIEW_H - 2 * padY) / h);
  return { s, ox: (VIEW_W - w * s) / 2, oy: (VIEW_H - h * s) / 2 };
}

// ---------------------------------------------------------------------------

function RectAreaGrid({ v, step, p, palette, unit, band }: RendererProps) {
  const L = n(v, "length"), W = n(v, "width");
  const { s, ox, oy } = fit(L, W);
  const total = L * W;
  // Step 2 fills the first row; step 3 fills the rest row by row; step 4 shows all.
  const filled =
    step < 2 ? 0 : step === 2 ? Math.round(L * p) : step === 3 ? L + Math.round((total - L) * p) : total;
  const cells: ReactNode[] = [];
  for (let r = 0; r < W; r++)
    for (let c = 0; c < L; c++) {
      const i = r * L + c;
      const on = i < filled;
      cells.push(
        <rect key={i} x={ox + c * s} y={oy + r * s} width={s} height={s}
          fill={on ? SIGNATURE.blue : "transparent"} fillOpacity={on ? (r === 0 ? 0.35 : 0.2) : 0}
          stroke={palette.gridLine} strokeOpacity={reveal(step, 1, p)} />,
      );
    }
  return (
    <g>
      {cells}
      <rect x={ox} y={oy} width={L * s} height={W * s} fill="none" stroke={palette.text} strokeWidth={2} />
      {step >= 2 && s >= 18
        ? Array.from({ length: Math.min(filled, L) }, (_, c) => (
            <Label key={c} x={ox + (c + 0.5) * s} y={oy + 0.5 * s + 4} color={SIGNATURE.blue} size={Math.min(12, s * 0.45)}>{c + 1}</Label>
          ))
        : null}
      {step >= 3 && s >= 16
        ? Array.from({ length: Math.min(W, Math.ceil(filled / L)) }, (_, r) => (
            <Label key={`r${r}`} x={ox - 12} y={oy + (r + 0.5) * s + 4} color={palette.muted} size={11} anchor="end">{`row ${r + 1}`}</Label>
          ))
        : null}
      <Label x={ox + (L * s) / 2} y={oy + W * s + 22} color={palette.text}>{`${L} ${unit}`}</Label>
      <Label x={ox + L * s + 10} y={oy + (W * s) / 2 + 4} color={palette.text} anchor="start">{`${W} ${unit}`}</Label>
      {step >= 4 ? (
        <Label x={VIEW_W / 2} y={20} color={SIGNATURE.blue} size={15}>
          {band === "early" ? `${total} boxes` : `${L} × ${W} = ${total} ${unit}²`}
        </Label>
      ) : null}
    </g>
  );
}

function TriangleHalfRect({ v, step, p, palette, unit }: RendererProps) {
  const b = n(v, "base"), h = n(v, "height"), a = n(v, "apex");
  const { s, ox, oy } = fit(b, h);
  const X = (x: number) => ox + x * s;
  const Y = (y: number) => oy + (h - y) * s;
  const tri: [number, number][] = [[X(0), Y(0)], [X(b), Y(0)], [X(a), Y(h)]];
  const heightShown = reveal(step, 2, p);
  // Outside pieces (orange) turn half a circle about the middle of their cut and land on the inside pieces.
  const turn = reveal(step, 4, p) * 180;
  const outL: [number, number][] = [[X(0), Y(0)], [X(0), Y(h)], [X(a), Y(h)]];
  const outR: [number, number][] = [[X(b), Y(0)], [X(b), Y(h)], [X(a), Y(h)]];
  const midL = [(X(0) + X(a)) / 2, (Y(0) + Y(h)) / 2];
  const midR = [(X(b) + X(a)) / 2, (Y(0) + Y(h)) / 2];
  return (
    <g>
      <rect x={X(0)} y={Y(h)} width={b * s} height={h * s} fill={step >= 1 ? SIGNATURE.purple : "none"} fillOpacity={0.06}
        stroke={palette.muted} strokeDasharray="6 4" strokeWidth={1.5} />
      <polygon points={pts(tri)} fill={SIGNATURE.blue} fillOpacity={0.25} stroke={SIGNATURE.blue} strokeWidth={2} />
      {step >= 3 && a > 0 ? (
        <polygon points={pts(outL)} fill={SIGNATURE.orange} fillOpacity={0.35} stroke={SIGNATURE.orange}
          transform={`rotate(${turn} ${midL[0]} ${midL[1]})`} />
      ) : null}
      {step >= 3 && a < b ? (
        <polygon points={pts(outR)} fill={SIGNATURE.orange} fillOpacity={0.35} stroke={SIGNATURE.orange}
          transform={`rotate(${turn} ${midR[0]} ${midR[1]})`} />
      ) : null}
      {heightShown > 0 ? (
        <line x1={X(a)} y1={Y(h)} x2={X(a)} y2={lerp(Y(h), Y(0), heightShown)} stroke={SIGNATURE.red} strokeWidth={2} strokeDasharray="5 4" />
      ) : null}
      {heightShown >= 1 ? <Label x={X(a) + 8} y={Y(h / 2)} color={SIGNATURE.red} anchor="start">{`h = ${h} ${unit}`}</Label> : null}
      <Label x={X(b / 2)} y={Y(0) + 22} color={palette.text}>{`base = ${b} ${unit}`}</Label>
      {step >= 5 ? (
        <Label x={VIEW_W / 2} y={20} color={SIGNATURE.blue} size={15}>{`Triangle = ½ × ${b} × ${h} = ${v.area} ${unit}²`}</Label>
      ) : step >= 1 ? (
        <Label x={VIEW_W / 2} y={20} color={SIGNATURE.purple}>{`Rectangle = ${b} × ${h} = ${v.rect} ${unit}²`}</Label>
      ) : null}
    </g>
  );
}

function ParallelogramToRect({ v, step, p, palette, unit }: RendererProps) {
  const b = n(v, "base"), h = n(v, "height"), sl = n(v, "slant");
  const { s, ox, oy } = fit(b + sl, h);
  const X = (x: number) => ox + x * s;
  const Y = (y: number) => oy + (h - y) * s;
  const shift = reveal(step, 3, p) * b;
  const body: [number, number][] = [[X(sl), Y(0)], [X(b), Y(0)], [X(b + sl), Y(h)], [X(sl), Y(h)]];
  const cut: [number, number][] = [[X(0 + shift), Y(0)], [X(sl + shift), Y(0)], [X(sl + shift), Y(h)]];
  const para: [number, number][] = [[X(0), Y(0)], [X(b), Y(0)], [X(b + sl), Y(h)], [X(sl), Y(h)]];
  const heightShown = reveal(step, 1, p);
  return (
    <g>
      {step < 2 ? (
        <polygon points={pts(para)} fill={SIGNATURE.blue} fillOpacity={0.22} stroke={SIGNATURE.blue} strokeWidth={2} />
      ) : (
        <>
          <polygon points={pts(body)} fill={SIGNATURE.blue} fillOpacity={0.22} stroke={SIGNATURE.blue} strokeWidth={2} />
          <polygon points={pts(cut)} fill={SIGNATURE.orange} fillOpacity={0.4} stroke={SIGNATURE.orange} strokeWidth={2} />
        </>
      )}
      {heightShown > 0 ? (
        <line x1={X(sl)} y1={Y(h)} x2={X(sl)} y2={lerp(Y(h), Y(0), heightShown)} stroke={SIGNATURE.red} strokeWidth={2} strokeDasharray="5 4" />
      ) : null}
      {heightShown >= 1 ? <Label x={X(sl) + 8} y={Y(h / 2) + 4} color={SIGNATURE.red} anchor="start">{`${h} ${unit}`}</Label> : null}
      {step >= 4 ? (
        <rect x={X(sl)} y={Y(h)} width={b * s} height={h * s} fill="none" stroke={palette.text} strokeWidth={2.5} />
      ) : null}
      <Label x={step >= 4 ? X(sl + b / 2) : X(b / 2)} y={Y(0) + 22} color={palette.text}>{`base = ${b} ${unit}`}</Label>
      {step >= 5 ? <Label x={VIEW_W / 2} y={20} color={SIGNATURE.blue} size={15}>{`${b} × ${h} = ${v.area} ${unit}²`}</Label> : null}
    </g>
  );
}

function PathArea({ v, step, p, palette, unit }: RendererProps) {
  const OL = n(v, "outer_length"), OW = n(v, "outer_width"), IL = n(v, "inner_length"), IW = n(v, "inner_width");
  const { s, ox, oy } = fit(OL, OW);
  const ix = ox + ((OL - IL) / 2) * s, iy = oy + ((OW - IW) / 2) * s;
  const pathOn = reveal(step, 4, p);
  return (
    <g>
      <rect x={ox} y={oy} width={OL * s} height={OW * s}
        fill={pathOn > 0 ? SIGNATURE.orange : SIGNATURE.purple} fillOpacity={step >= 1 ? 0.12 + 0.25 * pathOn : 0}
        stroke={palette.text} strokeWidth={2} />
      {step >= 2 ? (
        <rect x={ix} y={iy} width={IL * s} height={IW * s} fill={SIGNATURE.green}
          fillOpacity={step >= 3 ? 0.35 * reveal(step, 3, p) + (step > 3 ? 0 : 0) : 0}
          stroke={SIGNATURE.green} strokeWidth={2} strokeDasharray={step >= 3 ? undefined : "5 4"} />
      ) : null}
      {step >= 3 ? <Label x={ix + (IL * s) / 2} y={iy + (IW * s) / 2 + 4} color={SIGNATURE.green}>park</Label> : null}
      {step >= 4 ? <Label x={ox + (OL * s) / 2} y={oy + 14} color={SIGNATURE.orange} size={12}>path</Label> : null}
      <Label x={ox + (OL * s) / 2} y={oy + OW * s + 20} color={palette.text}>{`${OL} ${unit}`}</Label>
      <Label x={ox + OL * s + 8} y={oy + (OW * s) / 2 + 4} color={palette.text} anchor="start">{`${OW} ${unit}`}</Label>
      {step >= 2 ? (
        <>
          <Label x={ix + (IL * s) / 2} y={iy + IW * s - 6} color={SIGNATURE.green} size={11}>{`${IL} ${unit}`}</Label>
          <Label x={ix + 6} y={iy + (IW * s) / 2 + 18} color={SIGNATURE.green} size={11} anchor="start">{`${IW} ${unit}`}</Label>
        </>
      ) : null}
      {step >= 5 ? <Label x={VIEW_W / 2} y={16} color={SIGNATURE.orange} size={15}>{`${v.outer} − ${v.inner} = ${v.path} ${unit}²`}</Label> : null}
    </g>
  );
}

function SquareDissection({ v, step, p, palette, unit }: RendererProps) {
  const side = n(v, "side"), ang = (n(v, "angle") * Math.PI) / 180;
  const tn = Math.tan(ang), c = Math.cos(ang), sn = Math.sin(ang);
  const big = side / c;
  const S = Math.min(VIEW_W, VIEW_H - 30) / (big * Math.SQRT2 + 0.6);
  const cx = VIEW_W / 2, cy = VIEW_H / 2 + 6;
  const P = ([x, y]: [number, number]): [number, number] => [cx + x * S, cy - y * S];
  const rot = ([x, y]: [number, number], k: number): [number, number] => {
    let a = x, b = y;
    for (let i = 0; i < k; i++) [a, b] = [-b, a];
    return [a, b];
  };
  const h = side / 2;
  const u: [number, number] = [c, sn], w: [number, number] = [-sn, c];
  const K: [number, number] = [-(big / 2) * (u[0] + w[0]), -(big / 2) * (u[1] + w[1])];
  const t = reveal(step, 3, p);
  const base: [number, number][] = [[0, 0], [h, h * tn], [h, h], [-h * tn, h]];
  const colors = [SIGNATURE.blue, SIGNATURE.purple, SIGNATURE.orange, SIGNATURE.green];
  const corners: [number, number][] = [];
  const pieces = [0, 1, 2, 3].map((k) => {
    const off = rot(K, k);
    const shape = base.map((q) => {
      const r = rot(q, k);
      return [r[0] + off[0] * t, r[1] + off[1] * t] as [number, number];
    });
    corners.push(shape[2]);
    return (
      <polygon key={k} points={pts(shape.map(P))} fill={step >= 2 ? colors[k] : SIGNATURE.blue}
        fillOpacity={step >= 2 ? 0.35 : 0.2} stroke={step >= 2 ? colors[k] : SIGNATURE.blue} strokeWidth={step >= 2 ? 1.5 : 0} />
    );
  });
  const cut = reveal(step, 1, p);
  const cutLine = (a: [number, number], b: [number, number]) => {
    const A = P(a), B = P(b);
    return <line x1={A[0]} y1={A[1]} x2={lerp(A[0], B[0], cut)} y2={lerp(A[1], B[1], cut)} stroke={SIGNATURE.red} strokeWidth={2} strokeDasharray="6 4" />;
  };
  const outer = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) =>
    P([(big / 2) * (a * u[0] + b * w[0]), (big / 2) * (a * u[1] + b * w[1])]),
  );
  return (
    <g>
      {pieces}
      {step <= 0 ? (
        <rect x={cx - h * S} y={cy - h * S} width={side * S} height={side * S} fill="none" stroke={palette.text} strokeWidth={2} />
      ) : null}
      {step === 0 ? <Label x={cx} y={cy + h * S + 18} color={palette.text}>{`${side} ${unit}`}</Label> : null}
      {step === 1 || (step === 2 && t === 0) ? (
        <>
          {cutLine([h, h * tn], [-h, -h * tn])}
          {cutLine([-h * tn, h], [h * tn, -h])}
        </>
      ) : null}
      {step >= 4 ? (
        <>
          <polygon points={pts(outer)} fill="none" stroke={palette.text} strokeWidth={2} />
          <polygon points={pts(corners.map(P))} fill="white" stroke={SIGNATURE.red} strokeDasharray="4 3" strokeWidth={1.5} />
          <Label x={cx} y={cy + 4} color={SIGNATURE.red} size={12}>hole</Label>
        </>
      ) : null}
      <Label x={VIEW_W / 2} y={16} color={palette.text} size={13}>
        {step >= 4 ? `Pieces ${v.pieces} = big ${v.big} − hole ${v.hole} (${unit}²)` : `Pieces = ${v.pieces} ${unit}²`}
      </Label>
    </g>
  );
}

function NumberLineJumps({ v, step, p, palette }: RendererProps) {
  const stops = (Array.isArray(v.stops) ? v.stops : []) as number[];
  const lo = Math.min(...stops), hi = Math.max(...stops);
  const span = Math.max(4, hi - lo);
  const pad = Math.max(1, Math.round(span * 0.1));
  const a = lo - pad, z = hi + pad;
  const x = (k: number) => 24 + ((k - a) / (z - a)) * (VIEW_W - 48);
  const y = 170;
  const every = z - a <= 24 ? 1 : z - a <= 60 ? 5 : 10;
  const ticks: ReactNode[] = [];
  for (let k = Math.ceil(a); k <= Math.floor(z); k++) {
    const major = k % every === 0;
    ticks.push(
      <g key={k}>
        <line x1={x(k)} y1={y - (major ? 7 : 4)} x2={x(k)} y2={y + (major ? 7 : 4)} stroke={palette.axisLine} />
        {major ? <text x={x(k)} y={y + 24} textAnchor="middle" fontSize={12} fill={palette.muted}>{k}</text> : null}
      </g>,
    );
  }
  // Step 0 = start; step i (1..jumps) draws hop i; the last step shows the answer.
  const hops = stops.length - 1;
  const arcs: ReactNode[] = [];
  let marker = stops[0];
  for (let i = 1; i <= hops; i++) {
    const shown = reveal(step, i, p);
    if (shown <= 0) break;
    const from = stops[i - 1], to = stops[i];
    const x1 = x(from), x2 = x(to);
    const lift = Math.min(70, 18 + Math.abs(x2 - x1) * 0.35);
    const forward = to >= from;
    const color = forward ? SIGNATURE.blue : SIGNATURE.red;
    const d = `M ${x1} ${y} Q ${(x1 + x2) / 2} ${y - lift * 2} ${x2} ${y}`;
    const len = Math.abs(x2 - x1) * 1.6 + lift * 2;
    arcs.push(
      <g key={i}>
        <path d={d} fill="none" stroke={color} strokeWidth={2.5} strokeDasharray={`${len * shown} ${len}`} />
        {shown >= 1 ? (
          <Label x={(x1 + x2) / 2} y={y - lift - 6} color={color} size={13}>{forward ? `+${to - from}` : `−${from - to}`}</Label>
        ) : null}
      </g>,
    );
    marker = shown >= 1 ? to : lerp(from, to, shown);
  }
  const done = step > hops;
  return (
    <g>
      <line x1={14} y1={y} x2={VIEW_W - 14} y2={y} stroke={palette.axisLine} strokeWidth={2} />
      {ticks}
      {arcs}
      <circle cx={x(stops[0])} cy={y} r={5} fill={palette.muted} />
      <circle cx={x(marker)} cy={y} r={9} fill={done ? SIGNATURE.green : SIGNATURE.orange} stroke="white" strokeWidth={2} />
      {done ? <Label x={x(stops[hops])} y={y + 44} color={SIGNATURE.green} size={15}>{`= ${v.end}`}</Label> : null}
    </g>
  );
}

function SamePerimeter({ v, step, p, palette, unit }: RendererProps) {
  const P = n(v, "perimeter"), L = n(v, "length"), W = n(v, "width");
  const half = P / 2;
  const maxSide = half - 1;
  const s = Math.min(150 / maxSide, 22);
  const ox = 24, oy = 50;
  const options = Array.from({ length: maxSide }, (_, i) => i + 1);
  const best = n(v, "best");
  const chartX = 230, chartW = 150, chartH = 150, chartY = 200;
  const bw = chartW / options.length;
  const gridOn = reveal(step, 2, p);
  const cells: ReactNode[] = [];
  if (gridOn > 0)
    for (let r = 0; r < W; r++)
      for (let c = 0; c < L; c++)
        cells.push(<rect key={`${r}-${c}`} x={ox + c * s} y={oy + r * s} width={s} height={s} fill={SIGNATURE.blue} fillOpacity={0.22 * gridOn} stroke={palette.gridLine} />);
  return (
    <g>
      {cells}
      <rect x={ox} y={oy} width={L * s} height={W * s} fill="none" stroke={SIGNATURE.orange} strokeWidth={3} />
      <Label x={ox + (L * s) / 2} y={oy - 8} color={palette.text}>{`${L} ${unit}`}</Label>
      <Label x={ox + L * s + 6} y={oy + (W * s) / 2 + 4} color={palette.text} anchor="start">{`${W} ${unit}`}</Label>
      <Label x={ox} y={24} color={SIGNATURE.orange} anchor="start">{`Perimeter = ${P} ${unit}`}</Label>
      {step >= 2 ? <Label x={ox} y={VIEW_H - 8} color={SIGNATURE.blue} anchor="start">{`Area = ${v.area} ${unit}²`}</Label> : null}
      {step >= 3 ? (
        <g>
          {options.map((l, i) => {
            const area = l * (half - l);
            const bh = (area / best) * (chartH - 20) * reveal(step, 3, p);
            return (
              <rect key={l} x={chartX + i * bw + 1} y={chartY - bh} width={Math.max(2, bw - 2)} height={bh}
                fill={l === L ? SIGNATURE.blue : palette.gridLine} />
            );
          })}
          <line x1={chartX} y1={chartY} x2={chartX + chartW} y2={chartY} stroke={palette.axisLine} />
          <Label x={chartX + chartW / 2} y={chartY + 18} color={palette.muted} size={11}>length →</Label>
          <Label x={chartX + chartW / 2} y={chartY - chartH + 4} color={palette.muted} size={11}>area for each length</Label>
        </g>
      ) : null}
    </g>
  );
}

function FractionBar({ v, step, p, palette }: RendererProps) {
  const d = n(v, "denominator"), num = n(v, "numerator");
  const ox = 30, oy = 100, w = VIEW_W - 60, h = 60;
  const pw = w / d;
  const cuts = reveal(step, 1, p);
  const coloured = step < 3 ? (step === 2 ? 1 : 0) : step === 3 ? Math.round(num * p) : num;
  const shownCuts = Math.round((d - 1) * cuts);
  return (
    <g>
      {Array.from({ length: d }, (_, i) => (
        <rect key={i} x={ox + i * pw} y={oy} width={pw} height={h}
          fill={i < coloured ? (step === 2 ? SIGNATURE.purple : SIGNATURE.orange) : "#f5e6d3"} fillOpacity={i < coloured ? 0.7 : 1} />
      ))}
      {Array.from({ length: shownCuts }, (_, i) => (
        <line key={i} x1={ox + (i + 1) * pw} y1={oy - 4} x2={ox + (i + 1) * pw} y2={oy + h + 4} stroke={palette.text} strokeWidth={2} />
      ))}
      <rect x={ox} y={oy} width={w} height={h} fill="none" stroke={palette.text} strokeWidth={2.5} rx={4} />
      {step === 2 ? <Label x={ox + pw / 2} y={oy - 12} color={SIGNATURE.purple}>{`1/${d}`}</Label> : null}
      {step >= 3 ? <Label x={VIEW_W / 2} y={oy + h + 40} color={SIGNATURE.orange} size={18}>{`${num}/${d}`}</Label> : null}
      {step >= 1 && d <= 12 && cuts >= 1
        ? Array.from({ length: d }, (_, i) => (
            <text key={i} x={ox + (i + 0.5) * pw} y={oy + h / 2 + 5} textAnchor="middle" fontSize={12} fill={palette.muted}>{i + 1}</text>
          ))
        : null}
    </g>
  );
}

const BASE_RENDERERS: Record<SceneTemplate, (props: RendererProps) => JSX.Element> = {
  rect_area_grid: RectAreaGrid,
  triangle_half_rect: TriangleHalfRect,
  parallelogram_to_rect: ParallelogramToRect,
  path_area: PathArea,
  square_dissection: SquareDissection,
  number_line_jumps: NumberLineJumps,
  same_perimeter: SamePerimeter,
  fraction_bar: FractionBar,
};

export { fmt };
export { BASE_RENDERERS };
