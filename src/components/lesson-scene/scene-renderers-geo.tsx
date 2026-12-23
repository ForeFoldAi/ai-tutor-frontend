/**
 * One renderer for every server-built "primitive" scene (geometry, constructions, number
 * pictures, charts, atoms, fields...). The server computed every point and tagged each
 * primitive with the step `s` where it appears; this file only draws them, in maths
 * coordinates (y up), growing the current step's primitives with the motion progress `p`.
 */
import type { ReactNode } from "react";
import { SIGNATURE, type Palette } from "@/components/math-lesson/design-tokens";
import { VIEW_H, VIEW_W, type RendererProps } from "./scene-renderers";
import { useClock } from "./scene-renderers-sims";

type XY = [number, number];
type Prim = {
  t: string;
  s: number;
  until?: number;
  a?: XY;
  b?: XY;
  c?: XY;
  at?: XY;
  pts?: XY[];
  r?: number;
  rx?: number;
  ry?: number;
  from?: number;
  to?: number;
  label?: string;
  text?: string;
  color?: string;
  fill?: string;
  op?: number;
  dash?: boolean;
  w?: number;
  fs?: number;
  anchor?: "start" | "middle" | "end";
  box?: boolean;
  full?: boolean;
  n?: number;
  period?: number;
  phase?: number;
  size?: number;
  speed?: number;
  arrow?: boolean | "mid";
  dist?: number;
  dur?: number;
  bw?: number;
  bh?: number;
  sz?: number;
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
  rot?: { c: XY; by: number };
  slide?: { dx: number; from: number };
  cols?: number;
  rows?: number;
  on?: number[];
  numbers?: boolean;
};

const ANIMATED = new Set(["orbit", "flow", "slide"]);

function colour(name: string | undefined, palette: Palette, fallback: string): string {
  if (!name) return fallback;
  if (name.startsWith("#") || name === "none" || name === "white") return name;
  if (name === "muted") return palette.muted;
  if (name === "text") return palette.text;
  return (SIGNATURE as Record<string, string>)[name] ?? fallback;
}

function head(x: number, y: number, ang: number, color: string, size = 8) {
  return (
    <polygon
      points={`${x},${y} ${x - size * Math.cos(ang - 0.45)},${y - size * Math.sin(ang - 0.45)} ${x - size * Math.cos(ang + 0.45)},${y - size * Math.sin(ang + 0.45)}`}
      fill={color}
    />
  );
}

export function GeoScene({ v, step, p, palette }: RendererProps) {
  const prims = (Array.isArray(v.prims) ? v.prims : []) as unknown as Prim[];
  const bbox = (Array.isArray(v.bbox) ? v.bbox : [0, 0, 10, 10]) as number[];
  const visible = prims.filter((q) => q.s <= step && (q.until === undefined || step < q.until));
  const moving = visible.some((q) => ANIMATED.has(q.t) || (q.slide && step >= q.slide.from));
  const clock = useClock(step, moving);

  const pad = 18;
  const [x0, y0, x1, y1] = bbox;
  const k = Math.min((VIEW_W - 2 * pad) / (x1 - x0 || 1), (VIEW_H - 2 * pad) / (y1 - y0 || 1));
  const ox = (VIEW_W - (x1 - x0) * k) / 2;
  const oy = (VIEW_H - (y1 - y0) * k) / 2;
  const X = (x: number) => ox + (x - x0) * k;
  const Y = (y: number) => oy + (y1 - y) * k;
  const P = (q: XY) => [X(q[0]), Y(q[1])] as const;
  const polar = (c: XY, r: number, deg: number): XY => [c[0] + r * Math.cos((deg * Math.PI) / 180), c[1] + r * Math.sin((deg * Math.PI) / 180)];

  // Shapes and their force arrows slide together (forces_sim): speeding up, then holding.
  const slideShift = (q: Prim) => {
    if (!q.slide || step < q.slide.from) return 0;
    const u = Math.min(1, (clock % 3.5) / 2.5);
    return q.slide.dx * k * u * u;
  };
  const out: ReactNode[] = [];
  visible.forEach((q, i) => {
    const t = q.s < step ? 1 : p;
    const stroke = colour(q.color, palette, palette.text);
    const fillC = colour(q.fill, palette, "none");
    const sw = q.w ?? 2;
    const dash = q.dash ? "6 4" : undefined;
    const key = `${i}-${q.t}`;
    switch (q.t) {
      case "seg":
      case "ray":
      case "line":
      case "arrow": {
        const [ax0, ay] = P(q.a!);
        const [bx0, by] = P(q.b!);
        const ax = ax0 + slideShift(q), bx = bx0 + slideShift(q);
        let sx = ax, sy = ay, ex = bx, ey = by;
        if (q.t === "line") {
          const dx = (bx - ax) * 0.18, dy = (by - ay) * 0.18;
          sx -= dx; sy -= dy; ex += dx; ey += dy;
        } else if (q.t === "ray") {
          ex += (bx - ax) * 0.12; ey += (by - ay) * 0.12;
        }
        const gx = sx + (ex - sx) * t, gy = sy + (ey - sy) * t;
        const ang = Math.atan2(ey - sy, ex - sx);
        out.push(
          <g key={key}>
            <line x1={sx} y1={sy} x2={gx} y2={gy} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinecap="round" />
            {(q.t !== "seg" && t >= 0.98) ? head(ex, ey, ang, stroke) : null}
            {q.t === "line" && t >= 0.98 ? head(sx, sy, ang + Math.PI, stroke) : null}
            {q.t === "arrow" && q.label && t >= 0.98 ? (
              <text x={(sx + ex) / 2} y={(sy + ey) / 2 - 8} fontSize={12} textAnchor="middle" fill={stroke}>{q.label}</text>
            ) : null}
          </g>,
        );
        break;
      }
      case "pt": {
        const [cx, cy] = P(q.at!);
        out.push(
          <g key={key} opacity={t}>
            <circle cx={cx} cy={cy} r={3.5} fill={colour(q.color, palette, palette.text)} />
            {q.label ? (
              <text x={cx + 6} y={cy - 6} fontSize={q.fs ?? 12} fill={palette.text} fontWeight={600}>{q.label}</text>
            ) : null}
          </g>,
        );
        break;
      }
      case "label": {
        const [lx, ly] = P(q.at!);
        const fs = q.fs ?? 12;
        const text = q.text ?? "";
        out.push(
          <g key={key} opacity={t}>
            {q.box ? (
              <rect x={lx - (text.length * fs * 0.32 + 7)} y={ly - fs * 0.75} width={text.length * fs * 0.64 + 14} height={fs * 1.5} rx={6}
                fill="white" stroke={colour(q.color, palette, palette.muted)} />
            ) : null}
            <text x={lx} y={ly + fs * 0.36} fontSize={fs} textAnchor={q.anchor ?? "middle"} fill={colour(q.color, palette, palette.text)} fontWeight={500}>
              {text}
            </text>
          </g>,
        );
        break;
      }
      case "circle": {
        const [cx, cy] = P(q.c!);
        out.push(
          <circle key={key} cx={cx} cy={cy} r={(q.r ?? 1) * k} opacity={t} fill={fillC === "none" ? "none" : fillC}
            fillOpacity={q.op ?? (q.fill === "white" ? 1 : 0.2)} stroke={q.color === "none" ? "none" : colour(q.color, palette, q.fill ? fillC : palette.text)}
            strokeWidth={sw} strokeDasharray={dash} />,
        );
        break;
      }
      case "ellipse": {
        const [cx, cy] = P(q.c!);
        out.push(
          <ellipse key={key} cx={cx} cy={cy} rx={(q.rx ?? 1) * k} ry={(q.ry ?? 1) * k} opacity={t} fill={fillC} fillOpacity={q.op ?? 0.2}
            stroke={colour(q.color, palette, q.fill ? fillC : palette.text)} strokeWidth={sw} strokeDasharray={dash} />,
        );
        break;
      }
      case "arc":
      case "sector": {
        const from = q.from ?? 0, to = q.to ?? 90;
        const end = from + (to - from) * (q.t === "arc" ? t : 1);
        const n = Math.max(2, Math.ceil(Math.abs(end - from) / 4));
        const pts: string[] = [];
        for (let j = 0; j <= n; j++) {
          const [px, py] = P(polar(q.c!, q.r ?? 1, from + ((end - from) * j) / n));
          pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
        }
        if (q.t === "sector") {
          const [cx, cy] = P(q.c!);
          out.push(<polygon key={key} points={`${cx},${cy} ${pts.join(" ")}`} opacity={t} fill={fillC} fillOpacity={q.op ?? 0.7} stroke="white" strokeWidth={1.5} />);
        } else {
          out.push(<polyline key={key} points={pts.join(" ")} fill="none" stroke={colour(q.color, palette, SIGNATURE.purple)} strokeWidth={q.w ?? 1.8} strokeDasharray={dash} />);
        }
        break;
      }
      case "angle": {
        const from = q.from ?? 0, to = q.to ?? 90;
        const rr = (q.r ?? 1) * k;
        const [cx, cy] = P(q.at!);
        const n = Math.max(2, Math.ceil(Math.abs(to - from) / 4));
        const pts: string[] = [`${cx},${cy}`];
        for (let j = 0; j <= n; j++) {
          const a = ((from + ((to - from) * j) / n) * Math.PI) / 180;
          pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy - rr * Math.sin(a)).toFixed(1)}`);
        }
        const mid = (((from + to) / 2) * Math.PI) / 180;
        out.push(
          <g key={key} opacity={t}>
            <polygon points={pts.join(" ")} fill={stroke} fillOpacity={0.22} stroke={stroke} strokeWidth={1.5} />
            {q.label ? (
              <text x={cx + (rr + 16) * Math.cos(mid)} y={cy - (rr + 16) * Math.sin(mid) + 4} fontSize={12} textAnchor="middle" fill={stroke} fontWeight={600}>
                {q.label}
              </text>
            ) : null}
          </g>,
        );
        break;
      }
      case "right": {
        const [cx, cy] = P(q.at!);
        const [ax, ay] = P(q.a!);
        const [bx, by] = P(q.b!);
        const L = 11;
        const ua = [(ax - cx) / Math.hypot(ax - cx, ay - cy), (ay - cy) / Math.hypot(ax - cx, ay - cy)];
        const ub = [(bx - cx) / Math.hypot(bx - cx, by - cy), (by - cy) / Math.hypot(bx - cx, by - cy)];
        out.push(
          <polyline key={key} opacity={t} fill="none" stroke={stroke} strokeWidth={1.8}
            points={`${cx + ua[0] * L},${cy + ua[1] * L} ${cx + (ua[0] + ub[0]) * L},${cy + (ua[1] + ub[1]) * L} ${cx + ub[0] * L},${cy + ub[1] * L}`} />,
        );
        break;
      }
      case "tick": {
        const [ax, ay] = P(q.a!);
        const [bx, by] = P(q.b!);
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        const L = Math.hypot(bx - ax, by - ay) || 1;
        const ux = (bx - ax) / L, uy = (by - ay) / L;
        const ticks: ReactNode[] = [];
        for (let j = 0; j < (q.n ?? 1); j++) {
          const off = (j - ((q.n ?? 1) - 1) / 2) * 5;
          const tx = mx + ux * off, ty = my + uy * off;
          ticks.push(<line key={j} x1={tx - uy * 6} y1={ty + ux * 6} x2={tx + uy * 6} y2={ty - ux * 6} stroke={stroke} strokeWidth={2} />);
        }
        out.push(<g key={key} opacity={t}>{ticks}</g>);
        break;
      }
      case "poly": {
        let pts = (q.pts ?? []).map(P);
        if (q.rot && q.s === step) {
          const [cx, cy] = P(q.rot.c);
          const a = (-q.rot.by * t * Math.PI) / 180;
          pts = pts.map(([px, py]) => [cx + (px - cx) * Math.cos(a) - (py - cy) * Math.sin(a), cy + (px - cx) * Math.sin(a) + (py - cy) * Math.cos(a)] as const);
        }
        const shift = slideShift(q);
        out.push(
          <polygon key={key} points={pts.map(([px, py]) => `${(px + shift).toFixed(1)},${py.toFixed(1)}`).join(" ")}
            opacity={q.rot ? 1 : t} fill={fillC} fillOpacity={q.op ?? (q.fill === "none" ? 0 : 0.25)}
            stroke={q.color === "none" ? "none" : colour(q.color, palette, q.fill && q.fill !== "none" ? fillC : palette.text)}
            strokeWidth={q.w ?? 1.5} strokeDasharray={dash} />,
        );
        break;
      }
      case "cells": {
        const cols = q.cols ?? 1, rows = q.rows ?? 1;
        out.push(
          <g key={key} opacity={t}>
            {(q.on ?? []).map((n) => {
              const cx = (n - 1) % cols, cy = rows - 1 - Math.floor((n - 1) / cols);
              return q.numbers ? (
                <text key={n} x={X(cx + 0.5)} y={Y(cy + 0.5) + (q.fs ?? 12) * 0.36} fontSize={q.fs ?? 12} textAnchor="middle" fill={palette.text} fontWeight={500}>{n}</text>
              ) : (
                <rect key={n} x={X(cx + 0.05)} y={Y(cy + 0.95)} width={0.9 * k} height={0.9 * k} rx={2} fill={fillC} fillOpacity={q.fill === "none" ? 0 : q.op ?? 0.25}
                  stroke={q.color === "none" ? "none" : stroke} strokeWidth={sw} />
              );
            })}
          </g>,
        );
        break;
      }
      case "path": {
        const pts = (q.pts ?? []).map(P);
        const nShow = Math.max(2, Math.round(pts.length * t));
        const shown = pts.slice(0, nShow);
        const mid = Math.floor(pts.length / 2);
        out.push(
          <g key={key}>
            <polyline points={shown.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ")} fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeOpacity={q.op ?? 1} strokeLinejoin="round" />
            {q.arrow && t >= 0.98 && pts.length > 2
              ? q.arrow === "mid"
                ? head(pts[mid][0], pts[mid][1], Math.atan2(pts[mid][1] - pts[mid - 1][1], pts[mid][0] - pts[mid - 1][0]), stroke, 7)
                : head(pts[pts.length - 1][0], pts[pts.length - 1][1], Math.atan2(pts[pts.length - 1][1] - pts[pts.length - 2][1], pts[pts.length - 1][0] - pts[pts.length - 2][0]), stroke, 7)
              : null}
          </g>,
        );
        break;
      }
      case "grid": {
        const items: ReactNode[] = [];
        const gx0 = Math.ceil(q.x0 ?? 0), gx1 = Math.floor(q.x1 ?? 1), gy0 = Math.ceil(q.y0 ?? 0), gy1 = Math.floor(q.y1 ?? 1);
        const every = gx1 - gx0 > 14 ? 2 : 1;
        for (let x = gx0; x <= gx1; x++) {
          items.push(<line key={`gx${x}`} x1={X(x)} y1={Y(gy0)} x2={X(x)} y2={Y(gy1)} stroke={palette.gridLine} strokeWidth={x === 0 ? 0 : 1} />);
          if (x !== 0 && x % every === 0) items.push(<text key={`tx${x}`} x={X(x)} y={Y(0) + 12} fontSize={9} textAnchor="middle" fill={palette.muted}>{x}</text>);
        }
        for (let y = gy0; y <= gy1; y++) {
          items.push(<line key={`gy${y}`} x1={X(gx0)} y1={Y(y)} x2={X(gx1)} y2={Y(y)} stroke={palette.gridLine} strokeWidth={y === 0 ? 0 : 1} />);
          if (y !== 0 && y % every === 0) items.push(<text key={`ty${y}`} x={X(0) - 4} y={Y(y) + 3} fontSize={9} textAnchor="end" fill={palette.muted}>{y}</text>);
        }
        items.push(<line key="ax" x1={X(gx0)} y1={Y(0)} x2={X(gx1)} y2={Y(0)} stroke={palette.axisLine} strokeWidth={1.5} />);
        items.push(<line key="ay" x1={X(0)} y1={Y(gy0)} x2={X(0)} y2={Y(gy1)} stroke={palette.axisLine} strokeWidth={1.5} />);
        out.push(<g key={key} opacity={t}>{items}</g>);
        break;
      }
      case "protractor": {
        const [cx, cy] = P(q.c!);
        const rr = (q.r ?? 4) * k;
        const span = q.full ? 360 : 180;
        const ticks: ReactNode[] = [];
        for (let d = 0; d <= span; d += 10) {
          const a = (d * Math.PI) / 180;
          const long = d % 30 === 0;
          ticks.push(<line key={d} x1={cx + rr * Math.cos(a)} y1={cy - rr * Math.sin(a)} x2={cx + (rr - (long ? 10 : 5)) * Math.cos(a)} y2={cy - (rr - (long ? 10 : 5)) * Math.sin(a)} stroke={SIGNATURE.blue} strokeWidth={1} />);
          if (long && d < 360) ticks.push(<text key={`l${d}`} x={cx + (rr - 18) * Math.cos(a)} y={cy - (rr - 18) * Math.sin(a) + 3} fontSize={8} textAnchor="middle" fill={SIGNATURE.blue}>{d}</text>);
        }
        out.push(
          <g key={key} opacity={t * 0.9}>
            {q.full ? <circle cx={cx} cy={cy} r={rr} fill={SIGNATURE.blue} fillOpacity={0.06} stroke={SIGNATURE.blue} />
              : <path d={`M ${cx - rr} ${cy} A ${rr} ${rr} 0 0 1 ${cx + rr} ${cy} Z`} fill={SIGNATURE.blue} fillOpacity={0.06} stroke={SIGNATURE.blue} />}
            {ticks}
          </g>,
        );
        break;
      }
      case "orbit": {
        const [cx, cy] = P(q.c!);
        const rr = (q.r ?? 1) * k;
        const n = q.n ?? 1;
        const base = ((q.phase ?? 0) * Math.PI) / 180 + (clock / (q.period ?? 6)) * 2 * Math.PI;
        const dots: ReactNode[] = [];
        for (let j = 0; j < n; j++) {
          const a = base + (2 * Math.PI * j) / n;
          dots.push(<circle key={j} cx={cx + rr * Math.cos(a)} cy={cy - rr * Math.sin(a)} r={q.size ?? 4} fill={stroke} />);
          if (q.label && j === 0)
            dots.push(<text key="l" x={cx + rr * Math.cos(a) + 6} y={cy - rr * Math.sin(a) - 5} fontSize={9} fill={palette.muted}>{q.label}</text>);
        }
        out.push(<g key={key} opacity={t}>{dots}</g>);
        break;
      }
      case "flow": {
        const pts = (q.pts ?? []).map(P);
        const segs: number[] = [];
        let total = 0;
        for (let j = 1; j < pts.length; j++) {
          const L = Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
          segs.push(L);
          total += L;
        }
        const at = (u: number) => {
          let d = (((u % 1) + 1) % 1) * total;
          for (let j = 0; j < segs.length; j++) {
            if (d <= segs[j]) {
              const f = segs[j] ? d / segs[j] : 0;
              return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f];
            }
            d -= segs[j];
          }
          return pts[pts.length - 1];
        };
        const n = q.n ?? 6;
        out.push(
          <g key={key} opacity={t}>
            <polyline points={pts.map(([px, py]) => `${px},${py}`).join(" ")} fill="none" stroke={stroke} strokeOpacity={0.25} strokeWidth={2} strokeDasharray="4 4" />
            {Array.from({ length: n }, (_, j) => {
              const [fx, fy] = at(j / n + clock * (q.speed ?? 0.15));
              return <circle key={j} cx={fx} cy={fy} r={3.5} fill={stroke} />;
            })}
          </g>,
        );
        break;
      }
      case "slide": {
        const [sx, sy] = P(q.a!);
        const u = Math.min(1, (clock % ((q.dur ?? 2.5) + 1.2)) / (q.dur ?? 2.5));
        const x = sx + (q.dist ?? 5) * k * (1 - (1 - u) * (1 - u));
        const bw = (q.bw ?? 0.7) * k, bh = (q.bh ?? 0.5) * k;
        out.push(<rect key={key} x={x} y={sy - bh} width={bw} height={bh} rx={3} fill={stroke} fillOpacity={0.8} opacity={t} />);
        break;
      }
      default:
        break;
    }
  });
  return <g>{out}</g>;
}

export const GEO_TEMPLATES = [
  "geometry_basics", "angle_types", "shape_sides", "symmetry", "solid_shapes", "quadrilateral_props",
  "congruent_triangles", "circle_theorem", "construction", "similar_triangles", "heights_distances",
  "section_point", "shadow_sim", "factor_tree", "hcf_lcm", "prime_sieve", "divisibility", "decimal_place",
  "rational_line", "sqrt_spiral", "algebra_tiles", "matchstick_pattern", "pictograph", "pie_chart", "histogram",
  "unit_convert", "time_elapsed", "atom_model", "periodic_table", "chemical_equation", "molecule", "solar_system",
  "magnet_field", "forces_sim", "friction_sim", "heat_transfer", "prism_sim", "punnett_square",
  "place_value_chart", "fraction_multiply", "solid_views", "polynomial_theorem", "euclid_postulates", "division_lemma", "trig_identity", "circle_segment", "combined_solid", "money", "calendar_month", "position_words", "ruler_measure", "thermometer", "indicator_test", "electric_heating", "eye_vision", "free_fall", "allotropes", "natural_phenomena", "bar_model", "bio_figure", "mirror_image",
  "solve_equation", "percent_change", "round_number", "standard_form", "recurring_decimal", "compare_numbers",
  "toggle_lockers", "factor_pairs", "square_tiles", "last_digit", "square_between", "repeated_percent", "mean_level", "diagonal_shapes", "scale_shape", "power_ladder",
] as const;

export const GEO_RENDERERS = Object.fromEntries(GEO_TEMPLATES.map((t) => [t, GeoScene])) as Record<
  (typeof GEO_TEMPLATES)[number],
  typeof GeoScene
>;
