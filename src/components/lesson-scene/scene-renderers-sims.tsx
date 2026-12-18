/**
 * Simulation scenes. They keep moving on their own (a running clock), while every number
 * they print comes from the server-checked values. Reduced-motion users get a still frame.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SIGNATURE } from "@/components/math-lesson/design-tokens";
import { Label, VIEW_H, VIEW_W, n, type RendererProps } from "./scene-renderers";

/** Seconds since mount (or since `resetKey` changed), ticking ~30 times a second. */
export function useClock(resetKey: unknown, running = true) {
  const [t, setT] = useState(0);
  const start = useRef(performance.now());
  useEffect(() => {
    start.current = performance.now();
    setT(0);
  }, [resetKey]);
  useEffect(() => {
    if (!running || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let id = 0;
    let last = 0;
    const tick = (now: number) => {
      if (now - last > 33) {
        last = now;
        setT((now - start.current) / 1000);
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [running]);
  return t;
}

const num = (x: unknown): number => {
  const head = String(x).trim().split(" ")[0];
  if (head.includes("/")) {
    const [a, b] = head.split("/").map(Number);
    return a / b;
  }
  return Number(head);
};
const rad = (d: number) => (d * Math.PI) / 180;

function Dots({ path, t, count, speed, color }: { path: (s: number) => [number, number]; t: number; count: number; speed: number; color: string }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const s = (((i / count + t * speed) % 1) + 1) % 1;
        const [x, y] = path(s);
        return <circle key={i} cx={x} cy={y} r={3.2} fill={color} />;
      })}
    </>
  );
}

function MotionSim({ v, step, palette }: RendererProps) {
  const u = num(v.u), a = num(v.a), T = n(v, "time");
  const S = u * T + 0.5 * a * T * T || 1;
  const t = useClock(T);
  const loop = 5; // seconds of animation for the whole trip
  const st = ((t % (loop + 1.2)) / loop) * T;
  const simT = Math.min(T, st);
  const s = u * simT + 0.5 * a * simT * simT;
  const road = { x0: 20, x1: VIEW_W - 20, y: 60 };
  const gx = (tt: number) => 60 + (tt / T) * (VIEW_W - 90);
  const gy = (d: number) => 230 - (d / S) * 130;
  const curve: string[] = [];
  for (let k = 0; k <= 40; k++) {
    const tt = (k / 40) * simT;
    curve.push(`${k ? "L" : "M"} ${gx(tt).toFixed(1)} ${gy(u * tt + 0.5 * a * tt * tt).toFixed(1)}`);
  }
  const carX = road.x0 + (s / S) * (road.x1 - road.x0 - 40);
  return (
    <g>
      <line x1={road.x0} y1={road.y + 14} x2={road.x1} y2={road.y + 14} stroke={palette.axisLine} strokeWidth={3} />
      <g transform={`translate(${carX} ${road.y - 6})`}>
        <rect width={40} height={16} rx={4} fill={SIGNATURE.red} />
        <rect x={8} y={-8} width={22} height={10} rx={3} fill={SIGNATURE.red} fillOpacity={0.7} />
        <circle cx={9} cy={18} r={5} fill={palette.text} />
        <circle cx={31} cy={18} r={5} fill={palette.text} />
      </g>
      <Label x={VIEW_W - 20} y={24} color={palette.text} anchor="end" size={12}>{`t = ${simT.toFixed(1)} s   d = ${s.toFixed(1)} m`}</Label>
      <line x1={60} y1={230} x2={VIEW_W - 24} y2={230} stroke={palette.axisLine} />
      <line x1={60} y1={230} x2={60} y2={96} stroke={palette.axisLine} />
      <text x={VIEW_W - 30} y={246} fontSize={11} fill={palette.muted}>time</text>
      <text x={20} y={104} fontSize={11} fill={palette.muted}>distance</text>
      {step >= 0 ? <path d={curve.join(" ")} fill="none" stroke={SIGNATURE.blue} strokeWidth={2.5} /> : null}
      <circle cx={gx(simT)} cy={gy(s)} r={4} fill={SIGNATURE.red} />
    </g>
  );
}

function RayScene({ v, mode, palette }: { v: RendererProps["v"]; mode: "refract" | "reflect"; palette: RendererProps["palette"] }) {
  const t = useClock(`${v.angle}${v.from}${v.to}`);
  const i = n(v, "angle");
  const O: [number, number] = [VIEW_W / 2, mode === "refract" ? 130 : 200];
  const L = 120;
  const inc: [number, number] = [O[0] - L * Math.sin(rad(i)), O[1] - L * Math.cos(rad(i))];
  const tir = Boolean(v.tir);
  const r = v.r === null || v.r === undefined ? i : Number(v.r);
  const out: [number, number] =
    mode === "reflect" || tir
      ? [O[0] + L * Math.sin(rad(i)), O[1] - L * Math.cos(rad(i))]
      : [O[0] + L * Math.sin(rad(r)), O[1] + L * Math.cos(rad(r))];
  const seg = (a: [number, number], b: [number, number]) => (s: number): [number, number] => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
  const arc = (from: number, to: number, down: boolean, color: string, label: string) => {
    const R = 34;
    const a0 = rad(from), a1 = rad(to);
    const sx = O[0] + R * Math.sin(a0), sy = O[1] + (down ? 1 : -1) * R * Math.cos(a0);
    const ex = O[0] + R * Math.sin(a1), ey = O[1] + (down ? 1 : -1) * R * Math.cos(a1);
    return (
      <g>
        <path d={`M ${sx} ${sy} A ${R} ${R} 0 0 ${down === to > from ? 0 : 1} ${ex} ${ey}`} fill="none" stroke={color} strokeWidth={2} />
        <text x={O[0] + (R + 16) * Math.sin(rad((from + to) / 2))} y={O[1] + (down ? 1 : -1) * (R + 16) * Math.cos(rad((from + to) / 2)) + 4} fontSize={12} textAnchor="middle" fill={color}>{label}</text>
      </g>
    );
  };
  return (
    <g>
      {mode === "refract" ? (
        <>
          <rect x={0} y={O[1]} width={VIEW_W} height={VIEW_H - O[1]} fill={SIGNATURE.blue} fillOpacity={0.1} />
          <text x={12} y={24} fontSize={12} fill={palette.muted}>{String(v.from)}</text>
          <text x={12} y={VIEW_H - 10} fontSize={12} fill={palette.muted}>{String(v.to)}</text>
        </>
      ) : (
        <rect x={60} y={O[1]} width={VIEW_W - 120} height={8} fill={palette.muted} />
      )}
      <line x1={0} y1={O[1]} x2={VIEW_W} y2={O[1]} stroke={palette.text} strokeWidth={mode === "reflect" ? 0 : 1.5} />
      <line x1={O[0]} y1={O[1] - 115} x2={O[0]} y2={mode === "refract" ? O[1] + 115 : O[1]} stroke={palette.muted} strokeDasharray="6 4" />
      <line x1={inc[0]} y1={inc[1]} x2={O[0]} y2={O[1]} stroke={SIGNATURE.orange} strokeWidth={3} />
      <line x1={O[0]} y1={O[1]} x2={out[0]} y2={out[1]} stroke={SIGNATURE.orange} strokeWidth={3} />
      <Dots path={(s) => (s < 0.5 ? seg(inc, O)(s * 2) : seg(O, out)((s - 0.5) * 2))} t={t} count={6} speed={0.35} color={SIGNATURE.red} />
      {i > 0 ? arc(-i, 0, false, SIGNATURE.purple, `${i}°`) : null}
      {i > 0 && (mode === "reflect" || tir) ? arc(0, i, false, SIGNATURE.green, `${i}°`) : null}
      {i > 0 && mode === "refract" && !tir ? arc(0, r, true, SIGNATURE.green, `${v.rLabel ?? Math.round(r)}°`) : null}
      {tir ? <Label x={VIEW_W / 2} y={VIEW_H - 20} color={SIGNATURE.red} size={13}>total internal reflection</Label> : null}
    </g>
  );
}

const RefractionSim = ({ v, palette }: RendererProps) => <RayScene v={v} mode="refract" palette={palette} />;
const ReflectionSim = ({ v, palette }: RendererProps) => <RayScene v={v} mode="reflect" palette={palette} />;

function CircuitSim({ v, palette }: RendererProps) {
  const t = useClock(`${v.voltage}${v.mode}`);
  const closed = Boolean(v.closed);
  const I = closed ? num(v.currentNum ?? v.current) : 0;
  const rs = (Array.isArray(v.resistors) ? v.resistors : []).map(String);
  const x0 = 50, x1 = VIEW_W - 50, y0 = 50, y1 = 210;
  const per = 2 * (x1 - x0) + 2 * (y1 - y0);
  const loop = (s: number): [number, number] => {
    let d = s * per;
    if (d < x1 - x0) return [x0 + d, y0];
    d -= x1 - x0;
    if (d < y1 - y0) return [x1, y0 + d];
    d -= y1 - y0;
    if (d < x1 - x0) return [x1 - d, y1];
    d -= x1 - x0;
    return [x0, y1 - d];
  };
  const glow = Math.min(1, I / 4);
  const parallel = v.mode === "parallel";
  return (
    <g>
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none" stroke={palette.text} strokeWidth={2.5} />
      {/* cell */}
      <rect x={x0 - 14} y={(y0 + y1) / 2 - 22} width={28} height={44} fill="white" />
      <line x1={x0 - 14} y1={(y0 + y1) / 2 - 8} x2={x0 + 14} y2={(y0 + y1) / 2 - 8} stroke={palette.text} strokeWidth={3} />
      <line x1={x0 - 7} y1={(y0 + y1) / 2 + 8} x2={x0 + 7} y2={(y0 + y1) / 2 + 8} stroke={palette.text} strokeWidth={5} />
      <Label x={x0 + 22} y={(y0 + y1) / 2 + 4} color={palette.text} anchor="start" size={12}>{`${v.voltage} V`}</Label>
      {/* resistors / bulbs on top */}
      {rs.map((r, i) => {
        const cx = parallel ? (x0 + x1) / 2 : x0 + ((i + 1) * (x1 - x0)) / (rs.length + 1);
        const cy = parallel ? y0 + 10 + i * 34 - (rs.length - 1) * 17 + 0 : y0;
        return (
          <g key={i}>
            {parallel && i > 0 ? (
              <>
                <line x1={cx - 70} y1={y0} x2={cx - 70} y2={cy} stroke={palette.text} strokeWidth={2} />
                <line x1={cx + 70} y1={y0} x2={cx + 70} y2={cy} stroke={palette.text} strokeWidth={2} />
                <line x1={cx - 70} y1={cy} x2={cx + 70} y2={cy} stroke={palette.text} strokeWidth={2} />
              </>
            ) : null}
            <circle cx={cx} cy={cy} r={16} fill={SIGNATURE.orange} fillOpacity={0.1 + 0.8 * glow} stroke={palette.text} strokeWidth={2} />
            <text x={cx} y={cy + 4} textAnchor="middle" fontSize={10} fill={palette.text}>{`${r}Ω`}</text>
          </g>
        );
      })}
      {/* switch */}
      <line x1={(x0 + x1) / 2 - 20} y1={y1} x2={(x0 + x1) / 2 + 20} y2={closed ? y1 : y1 - 20} stroke={palette.text} strokeWidth={3} />
      <rect x={(x0 + x1) / 2 - 18} y={y1 - 3} width={36} height={6} fill="white" opacity={closed ? 0 : 1} />
      {closed ? <Dots path={loop} t={t} count={18} speed={0.04 + 0.05 * Math.min(4, I)} color={SIGNATURE.blue} /> : null}
      {v.current !== undefined && closed ? <Label x={VIEW_W / 2} y={y1 + 30} color={SIGNATURE.blue} size={13}>{`I = ${v.current} A`}</Label> : null}
    </g>
  );
}

function ParticlesSim({ v, palette }: RendererProps) {
  const states = ["solid", "liquid", "gas"] as const;
  const [state, setState] = useState<(typeof states)[number]>((String(v.state) as "solid") || "solid");
  useEffect(() => setState(String(v.state) as "solid"), [v.state]);
  const t = useClock(state);
  const box = { x: 90, y: 30, w: 220, h: 190 };
  const k = 30;
  const dots: ReactNode[] = [];
  for (let i = 0; i < k; i++) {
    const seed = Math.sin(i * 12.9898) * 43758.5453;
    const r1 = seed - Math.floor(seed), r2 = (seed * 7.13) % 1;
    let x: number, y: number;
    if (state === "solid") {
      const c = i % 6, r = Math.floor(i / 6);
      x = box.x + 50 + c * 24 + Math.sin(t * 20 + i) * 2;
      y = box.y + box.h - 20 - r * 24 + Math.cos(t * 17 + i) * 2;
    } else if (state === "liquid") {
      const c = i % 8, r = Math.floor(i / 8);
      x = box.x + 20 + ((c * 25 + t * 20 * (r % 2 ? 1 : -1) + r1 * 20) % (box.w - 40) + box.w - 40) % (box.w - 40);
      y = box.y + box.h - 14 - r * 20 + Math.sin(t * 3 + i) * 4;
    } else {
      const vx = (r1 - 0.5) * 220, vy = (Math.abs(r2) - 0.5) * 220;
      const bounce = (p0: number, vel: number, lo: number, hi: number) => {
        const span = hi - lo;
        let pp = (p0 - lo + vel * t) % (2 * span);
        if (pp < 0) pp += 2 * span;
        return lo + (pp > span ? 2 * span - pp : pp);
      };
      x = bounce(box.x + 10 + r1 * (box.w - 20), vx, box.x + 8, box.x + box.w - 8);
      y = bounce(box.y + 10 + Math.abs(r2) * (box.h - 20), vy, box.y + 8, box.y + box.h - 8);
    }
    dots.push(<circle key={i} cx={x} cy={y} r={8} fill={state === "gas" ? SIGNATURE.purple : state === "liquid" ? SIGNATURE.blue : SIGNATURE.orange} fillOpacity={0.75} />);
  }
  const idx = states.indexOf(state);
  const button = (x: number, label: string, onClick: () => void, enabled: boolean) => (
    <g role="button" aria-label={label} style={{ cursor: enabled ? "pointer" : "default" }} opacity={enabled ? 1 : 0.35} onClick={enabled ? onClick : undefined}>
      <rect x={x} y={box.y + box.h / 2 - 16} width={70} height={32} rx={8} fill={label === "Heat" ? SIGNATURE.red : SIGNATURE.blue} fillOpacity={0.15} stroke={label === "Heat" ? SIGNATURE.red : SIGNATURE.blue} />
      <text x={x + 35} y={box.y + box.h / 2 + 5} textAnchor="middle" fontSize={13} fill={palette.text}>{label}</text>
    </g>
  );
  return (
    <g>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="none" stroke={palette.text} strokeWidth={2} />
      {dots}
      <Label x={box.x + box.w / 2} y={box.y + box.h + 22} color={palette.text} size={14}>{state}</Label>
      {button(8, "Cool", () => setState(states[idx - 1]), idx > 0)}
      {button(VIEW_W - 78, "Heat", () => setState(states[idx + 1]), idx < 2)}
    </g>
  );
}

function WaveSim({ v, palette }: RendererProps) {
  const t = useClock(0);
  const f = n(v, "frequency"), A = n(v, "amplitude");
  const path: string[] = [];
  for (let x = 0; x <= VIEW_W - 40; x += 3) {
    const y = VIEW_H / 2 - A * 16 * Math.sin((2 * Math.PI * f * x) / (VIEW_W - 40) - t * 4);
    path.push(`${x ? "L" : "M"} ${x + 20} ${y.toFixed(1)}`);
  }
  return (
    <g>
      <line x1={20} y1={VIEW_H / 2} x2={VIEW_W - 20} y2={VIEW_H / 2} stroke={palette.gridLine} />
      <path d={path.join(" ")} fill="none" stroke={SIGNATURE.purple} strokeWidth={3} />
      <Label x={24} y={24} color={palette.text} anchor="start" size={12}>{`pitch: ${f <= 3 ? "low" : f <= 7 ? "medium" : "high"}`}</Label>
      <Label x={VIEW_W - 24} y={24} color={palette.text} anchor="end" size={12}>{`loudness: ${A <= 2 ? "soft" : A <= 3 ? "medium" : "loud"}`}</Label>
    </g>
  );
}

function LensSim({ v, step, palette }: RendererProps) {
  const lens = v.kind === "convex_lens";
  const f = n(v, "focal_length"), d = n(v, "object_distance");
  const vv = num(v.vNum ?? v.v), m = num(v.mNum ?? v.m);
  const span = Math.max(2.2 * f, d, Math.min(Math.abs(vv), 4 * f)) * 1.1;
  const cx = lens ? VIEW_W / 2 : VIEW_W - 70;
  const sc = (lens ? VIEW_W / 2 - 20 : VIEW_W - 100) / span;
  const axisY = 140;
  const X = (pos: number) => cx + pos * sc; // pos in cm, sign convention: object at −d
  const objH = 40;
  const imgH = Math.max(-110, Math.min(110, objH * m));
  const imgX = lens ? X(vv) : X(vv);
  const real = Boolean(v.real);
  const top: [number, number] = [X(-d), axisY - objH];
  const img: [number, number] = [imgX, axisY - imgH];
  const fx = lens ? X(f) : X(-f);
  return (
    <g>
      <line x1={10} y1={axisY} x2={VIEW_W - 10} y2={axisY} stroke={palette.axisLine} />
      {lens ? (
        <ellipse cx={cx} cy={axisY} rx={8} ry={100} fill={SIGNATURE.blue} fillOpacity={0.18} stroke={SIGNATURE.blue} />
      ) : (
        <path d={`M ${cx} ${axisY - 100} Q ${cx + 22} ${axisY} ${cx} ${axisY + 100}`} fill="none" stroke={SIGNATURE.blue} strokeWidth={4} />
      )}
      {[-1, 1].map((sgn) => (lens || sgn < 0 ? (
        <g key={sgn}>
          <circle cx={X(sgn * f)} cy={axisY} r={3} fill={palette.text} />
          <text x={X(sgn * f)} y={axisY + 16} fontSize={11} textAnchor="middle" fill={palette.muted}>F</text>
          <circle cx={X(sgn * 2 * f)} cy={axisY} r={3} fill={palette.text} />
          <text x={X(sgn * 2 * f)} y={axisY + 16} fontSize={11} textAnchor="middle" fill={palette.muted}>2F</text>
        </g>
      ) : null))}
      <line x1={top[0]} y1={axisY} x2={top[0]} y2={top[1]} stroke={SIGNATURE.green} strokeWidth={4} markerEnd="" />
      <polygon points={`${top[0] - 6},${top[1] + 8} ${top[0] + 6},${top[1] + 8} ${top[0]},${top[1] - 2}`} fill={SIGNATURE.green} />
      {step >= 1 ? (
        <g stroke={SIGNATURE.orange} strokeWidth={1.8} fill="none">
          {/* Ray 1: parallel to the axis, then through (or away from) F. */}
          <line x1={top[0]} y1={top[1]} x2={cx} y2={top[1]} />
          <line x1={cx} y1={top[1]} x2={real ? img[0] : (lens ? cx + (cx - fx) * -3 : 10)} y2={real ? img[1] : top[1] + ((axisY - top[1]) / (fx - cx)) * ((lens ? cx + (cx - fx) * -3 : 10) - cx)} />
          {/* Ray 2: through the centre (lens) or pole (mirror). */}
          <line x1={top[0]} y1={top[1]} x2={real ? img[0] : cx + (cx - top[0])} y2={real ? img[1] : axisY + (axisY - top[1])} />
          {!real ? (
            <g strokeDasharray="5 4" stroke={SIGNATURE.purple}>
              <line x1={cx} y1={top[1]} x2={img[0]} y2={img[1]} />
              <line x1={cx} y1={axisY} x2={img[0]} y2={img[1]} />
            </g>
          ) : null}
        </g>
      ) : null}
      {step >= 2 ? (
        <g opacity={real ? 1 : 0.7}>
          <line x1={img[0]} y1={axisY} x2={img[0]} y2={img[1]} stroke={SIGNATURE.purple} strokeWidth={4} strokeDasharray={real ? undefined : "5 3"} />
          <Label x={img[0]} y={img[1] + (imgH > 0 ? -8 : 16)} color={SIGNATURE.purple} size={11}>image</Label>
        </g>
      ) : null}
      <Label x={14} y={22} color={palette.text} anchor="start" size={12}>{`u = −${d} cm, f = ${f} cm`}</Label>
      {step >= 4 ? <Label x={14} y={40} color={SIGNATURE.purple} anchor="start" size={12}>{`v = ${v.v} cm, m = ${v.m}`}</Label> : null}
    </g>
  );
}

function ProbabilitySim({ v, step, palette }: RendererProps) {
  const outcomes = (Array.isArray(v.outcomes) ? v.outcomes : []).map(String);
  const fav = (Array.isArray(v.favourable) ? v.favourable : []).map(String);
  const N = n(v, "trials");
  const running = step >= 2;
  const t = useClock(`${N}${running}`, running);
  const [counts, setCounts] = useState<number[]>(() => outcomes.map(() => 0));
  const done = useRef(0);
  useEffect(() => {
    setCounts(outcomes.map(() => 0));
    done.current = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [N, running, outcomes.length]);
  useEffect(() => {
    if (!running) return;
    const target = Math.min(N, Math.floor(t * Math.max(10, N / 4)));
    if (target <= done.current) return;
    // Roll now, outside the state updater: the updater runs later, after done.current has moved on.
    const rolls = target - done.current;
    const add = outcomes.map(() => 0);
    for (let i = 0; i < rolls; i++) add[Math.floor(Math.random() * outcomes.length)]++;
    done.current = target;
    setCounts((prev) => prev.map((c, i) => c + (add[i] ?? 0)));
  }, [t, running, N, outcomes.length]);
  const total = counts.reduce((a, b) => a + b, 0);
  const hit = counts.reduce((a, c, i) => a + (fav.includes(outcomes[i]) ? c : 0), 0);
  const bw = (VIEW_W - 80) / outcomes.length;
  const maxC = Math.max(1, ...counts);
  return (
    <g>
      {outcomes.map((o, i) => {
        const h = (counts[i] / maxC) * 130;
        return (
          <g key={o}>
            <rect x={50 + i * bw + 4} y={190 - h} width={bw - 8} height={h} fill={fav.includes(o) ? SIGNATURE.orange : SIGNATURE.blue} fillOpacity={0.6} />
            <text x={50 + (i + 0.5) * bw} y={206} fontSize={12} textAnchor="middle" fill={palette.text}>{o}</text>
            <text x={50 + (i + 0.5) * bw} y={186 - h} fontSize={10} textAnchor="middle" fill={palette.muted}>{counts[i]}</text>
          </g>
        );
      })}
      <Label x={14} y={24} color={palette.text} anchor="start" size={12}>{`Trials: ${total} / ${N}`}</Label>
      <Label x={14} y={44} color={SIGNATURE.orange} anchor="start" size={12}>{`Experiment: ${hit}/${total || 0} = ${total ? (hit / total).toFixed(2) : "—"}`}</Label>
      <Label x={VIEW_W - 14} y={24} color={SIGNATURE.green} anchor="end" size={12}>{`Theory: ${v.p} = ${v.pDecimal}`}</Label>
      {!running ? <Label x={VIEW_W / 2} y={120} color={palette.muted} size={13}>Press Play to start the experiment</Label> : null}
    </g>
  );
}

function LeverSim({ v, palette }: RendererProps) {
  const load = n(v, "load"), la = n(v, "load_arm"), ea = n(v, "effort_arm");
  const cx = VIEW_W / 2, y = 150;
  const s = Math.min(170 / la, 170 / ea, 4);
  return (
    <g>
      <polygon points={`${cx},${y + 4} ${cx - 16},${y + 34} ${cx + 16},${y + 34}`} fill={palette.muted} />
      <line x1={cx - la * s - 10} y1={y} x2={cx + ea * s + 10} y2={y} stroke={palette.text} strokeWidth={6} strokeLinecap="round" />
      <rect x={cx - la * s - 18} y={y - 40} width={36} height={36} fill={SIGNATURE.orange} fillOpacity={0.5} stroke={SIGNATURE.orange} />
      <Label x={cx - la * s} y={y - 48} color={SIGNATURE.orange} size={12}>{`${load} N`}</Label>
      <line x1={cx + ea * s} y1={y - 70} x2={cx + ea * s} y2={y - 6} stroke={SIGNATURE.blue} strokeWidth={3} />
      <polygon points={`${cx + ea * s - 7},${y - 16} ${cx + ea * s + 7},${y - 16} ${cx + ea * s},${y - 4}`} fill={SIGNATURE.blue} />
      <Label x={cx + ea * s} y={y - 78} color={SIGNATURE.blue} size={12}>{`effort ${v.effort} N`}</Label>
      <Label x={cx - (la * s) / 2} y={y + 22} color={palette.muted} size={11}>{`${la} cm`}</Label>
      <Label x={cx + (ea * s) / 2} y={y + 22} color={palette.muted} size={11}>{`${ea} cm`}</Label>
      <Label x={cx} y={y + 54} color={palette.muted} size={11}>fulcrum</Label>
    </g>
  );
}

function PhScale({ v, palette }: RendererProps) {
  const ph = num(v.ph);
  const x0 = 30, w = VIEW_W - 60;
  const colors = ["#d62728", "#e8552a", "#f08a2c", "#f6c02f", "#e8e43a", "#b8dc3c", "#7cc444", "#3aa64a", "#2fa38a", "#2f8fc0", "#3a6fc4", "#4b52b8", "#5a3ea8", "#5a2f8f", "#4a2373"];
  return (
    <g>
      {colors.map((c, i) => (
        <rect key={i} x={x0 + (i * w) / 15} y={110} width={w / 15 + 0.5} height={40} fill={c} />
      ))}
      {Array.from({ length: 15 }, (_, i) => (
        <text key={i} x={x0 + ((i + 0.5) * w) / 15} y={168} fontSize={11} textAnchor="middle" fill={palette.text}>{i}</text>
      ))}
      <polygon points={`${x0 + ((ph + 0.5) * w) / 15},104 ${x0 + ((ph + 0.5) * w) / 15 - 9},84 ${x0 + ((ph + 0.5) * w) / 15 + 9},84`} fill={palette.text} />
      <Label x={x0 + ((ph + 0.5) * w) / 15} y={76} color={palette.text} size={13}>{`${v.substance ? `${v.substance}: ` : ""}pH ${v.ph}`}</Label>
      <Label x={x0 + w * 0.2} y={200} color="#d62728" size={12}>acidic</Label>
      <Label x={x0 + w * 0.5} y={200} color="#3aa64a" size={12}>neutral</Label>
      <Label x={x0 + w * 0.8} y={200} color="#4b52b8" size={12}>basic</Label>
    </g>
  );
}

export const SIM_RENDERERS = {
  motion_sim: MotionSim,
  refraction_sim: RefractionSim,
  reflection_sim: ReflectionSim,
  circuit_sim: CircuitSim,
  particles_sim: ParticlesSim,
  wave_sim: WaveSim,
  lens_sim: LensSim,
  probability_sim: ProbabilitySim,
  lever_sim: LeverSim,
  ph_scale: PhScale,
};
