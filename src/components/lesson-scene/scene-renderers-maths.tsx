/**
 * Maths scenes built on the server (values and captions arrive checked). Each renderer draws
 * from those values only and reveals one caption's worth of the picture per step.
 */
import type { ReactNode } from "react";
import { SIGNATURE } from "@/components/math-lesson/design-tokens";
import { Label, VIEW_H, VIEW_W, fit, lerp, n, pts, reveal, type RendererProps } from "./scene-renderers";

const arr = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
/** "4/3 (≈ 1.33)" → 1.333…, "2.5" → 2.5 */
const num = (x: unknown): number => {
  const head = String(x).trim().split(" ")[0];
  if (head.includes("/")) {
    const [a, b] = head.split("/").map(Number);
    return a / b;
  }
  return Number(head);
};

// ---------------- Classes 1-5 ----------------

function PlaceValue({ v, step, p, palette }: RendererProps) {
  const parts = [
    { k: "thousands", size: 1000, color: SIGNATURE.purple },
    { k: "hundreds", size: 100, color: SIGNATURE.blue },
    { k: "tens", size: 10, color: SIGNATURE.green },
    { k: "ones", size: 1, color: SIGNATURE.orange },
  ].filter((x) => x.size <= Math.max(1, n(v, "number")) || x.size === 1);
  const colW = VIEW_W / parts.length;
  // Caption order: intro, then one per place value present, then the total.
  return (
    <g>
      {parts.map((pt, i) => {
        const count = n(v, pt.k);
        const shown = reveal(step, i + 1, p);
        const x0 = i * colW + 10;
        const items: ReactNode[] = [];
        for (let j = 0; j < Math.round(count * shown); j++) {
          if (pt.size >= 100) items.push(<rect key={j} x={x0 + (j % 3) * 30} y={40 + Math.floor(j / 3) * 34} width={26} height={26} fill={pt.color} fillOpacity={0.5} stroke={pt.color} />);
          else if (pt.size === 10) items.push(<rect key={j} x={x0 + j * 9} y={40} width={7} height={70} fill={pt.color} fillOpacity={0.55} stroke={pt.color} />);
          else items.push(<rect key={j} x={x0 + (j % 5) * 14} y={40 + Math.floor(j / 5) * 14} width={11} height={11} fill={pt.color} fillOpacity={0.6} />);
        }
        return (
          <g key={pt.k}>
            {items}
            <Label x={i * colW + colW / 2} y={VIEW_H - 40} color={pt.color}>{`${count} ${pt.k}`}</Label>
            <Label x={i * colW + colW / 2} y={VIEW_H - 20} color={palette.muted} size={12}>{`= ${count * pt.size}`}</Label>
          </g>
        );
      })}
      {step >= parts.length + 1 ? <Label x={VIEW_W / 2} y={20} color={palette.text} size={16}>{String(v.number)}</Label> : null}
    </g>
  );
}

function ArrayMultiply({ v, step, p, palette }: RendererProps) {
  const r = n(v, "rows"), c = n(v, "cols");
  const { s, ox, oy } = fit(c, r, 60, 40);
  const shownRows = step === 0 ? r * p : r;
  const shownCols = step === 0 ? c : step === 1 ? c * p : c;
  const dots: ReactNode[] = [];
  for (let i = 0; i < r; i++)
    for (let j = 0; j < c; j++) {
      const on = i < shownRows && (step >= 1 ? j < shownCols : j === 0);
      dots.push(<circle key={`${i}-${j}`} cx={ox + (j + 0.5) * s} cy={oy + (i + 0.5) * s} r={Math.min(10, s * 0.3)} fill={SIGNATURE.blue} opacity={on ? 0.85 : 0.12} />);
    }
  return (
    <g>
      {dots}
      {step >= 2
        ? Array.from({ length: r }, (_, i) => (
            <Label key={i} x={ox + c * s + 8} y={oy + (i + 0.5) * s + 4} color={palette.muted} size={11} anchor="start">{String(c)}</Label>
          ))
        : null}
      {step >= 3 ? <Label x={VIEW_W / 2} y={22} color={SIGNATURE.blue} size={16}>{`${r} × ${c} = ${v.product}`}</Label> : null}
    </g>
  );
}

function EqualShare({ v, step, p, palette }: RendererProps) {
  const total = n(v, "total"), g = n(v, "groups"), each = n(v, "each"), left = n(v, "left");
  const given = step < 2 ? 0 : step === 2 ? Math.floor(each * g * p) : each * g;
  const gw = VIEW_W / g;
  return (
    <g>
      {Array.from({ length: g }, (_, i) => (
        <g key={i}>
          <circle cx={(i + 0.5) * gw} cy={190} r={Math.min(26, gw * 0.4)} fill={SIGNATURE.purple} fillOpacity={0.12} stroke={SIGNATURE.purple} />
          <Label x={(i + 0.5) * gw} y={236} color={palette.muted} size={11}>{`friend ${i + 1}`}</Label>
        </g>
      ))}
      {Array.from({ length: total }, (_, k) => {
        const toFriend = k < given ? k % g : -1;
        const slot = Math.floor(k / g);
        const x = toFriend >= 0 ? (toFriend + 0.5) * gw - 14 + (slot % 4) * 9 : 20 + (k % 20) * 18;
        const y = toFriend >= 0 ? 176 + Math.floor(slot / 4) * 9 : 30 + Math.floor(k / 20) * 18;
        return <circle key={k} cx={x} cy={y} r={toFriend >= 0 ? 4 : 6} fill={k >= each * g ? SIGNATURE.red : SIGNATURE.orange} />;
      })}
      {step >= 4 && left ? <Label x={VIEW_W / 2} y={120} color={SIGNATURE.red}>{`${left} left over`}</Label> : null}
    </g>
  );
}

function MeasureCompare({ v, step, p, palette }: RendererProps) {
  const a = n(v, "a"), b = n(v, "b");
  const u = Math.min(18, (VIEW_W - 120) / Math.max(a, b));
  const row = (y: number, count: number, name: string, color: string, shown: number) => (
    <g>
      <rect x={100} y={y - 9} width={count * u} height={18} rx={9} fill={color} fillOpacity={0.35} stroke={color} />
      <Label x={92} y={y + 4} color={palette.text} anchor="end" size={12}>{name}</Label>
      {Array.from({ length: Math.round(count * shown) }, (_, i) => (
        <rect key={i} x={100 + i * u + 1} y={y + 14} width={u - 2} height={6} rx={3} fill={SIGNATURE.blue} />
      ))}
      {shown >= 1 ? <Label x={100 + count * u + 8} y={y + 4} color={SIGNATURE.blue} anchor="start" size={12}>{String(count)}</Label> : null}
    </g>
  );
  return (
    <g>
      {row(90, a, String(v.name_a), SIGNATURE.orange, step === 0 ? p : step >= 1 ? 1 : 0)}
      {row(170, b, String(v.name_b), SIGNATURE.green, reveal(step, 2, p))}
      <Label x={VIEW_W / 2} y={24} color={palette.muted} size={12}>{`1 block = 1 ${v.unit_name}`}</Label>
      {step >= 3 && v.longer ? <Label x={VIEW_W / 2} y={VIEW_H - 14} color={SIGNATURE.purple} size={14}>{`${v.longer} is longer`}</Label> : null}
    </g>
  );
}

function ClockTime({ v, step, p, palette }: RendererProps) {
  const cx = VIEW_W / 2, cy = VIEW_H / 2 + 4, R = 105;
  const ha = ((n(v, "hourAngle") - 90) * Math.PI) / 180;
  const ma = ((n(v, "minuteAngle") - 90) * Math.PI) / 180;
  return (
    <g>
      <circle cx={cx} cy={cy} r={R} fill="white" stroke={palette.text} strokeWidth={3} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = ((i + 1) * 30 - 90) * (Math.PI / 180);
        return <text key={i} x={cx + (R - 18) * Math.cos(a)} y={cy + (R - 18) * Math.sin(a) + 5} textAnchor="middle" fontSize={14} fontWeight={600} fill={palette.text}>{i + 1}</text>;
      })}
      <line x1={cx} y1={cy} x2={cx + 55 * Math.cos(ha)} y2={cy + 55 * Math.sin(ha)} stroke={SIGNATURE.red} strokeWidth={step === 0 ? 7 : 5} strokeLinecap="round" />
      <line x1={cx} y1={cy} x2={cx + 85 * Math.cos(ma)} y2={cy + 85 * Math.sin(ma)} stroke={SIGNATURE.blue} strokeWidth={step === 1 ? 5 : 3} strokeLinecap="round" opacity={step >= 1 ? 1 : 0.4 + 0.6 * p} />
      <circle cx={cx} cy={cy} r={5} fill={palette.text} />
      {step >= 3 ? <Label x={cx} y={20} color={palette.text} size={16}>{`${v.hour}:${String(v.minute).padStart(2, "0")}`}</Label> : null}
    </g>
  );
}

function MoneyCount({ v, step, p, palette }: RendererProps) {
  const items = arr<{ value: number; count: number }>(v.items);
  return (
    <g>
      {items.map((it, i) => {
        const shown = reveal(step, i + 1, p);
        const note = it.value >= 10;
        return (
          <g key={i} opacity={0.2 + 0.8 * shown}>
            {Array.from({ length: it.count }, (_, j) =>
              note ? (
                <rect key={j} x={20 + j * 14} y={18 + i * 38} width={56} height={28} rx={4} fill={SIGNATURE.green} fillOpacity={0.25} stroke={SIGNATURE.green} />
              ) : (
                <circle key={j} cx={34 + j * 22} cy={32 + i * 38} r={13} fill={SIGNATURE.orange} fillOpacity={0.3} stroke={SIGNATURE.orange} />
              ),
            )}
            <Label x={note ? 48 : 34} y={36 + i * 38} color={palette.text} size={11}>{`₹${it.value}`}</Label>
            <Label x={VIEW_W - 20} y={36 + i * 38} color={palette.text} anchor="end" size={12}>{`${it.count} × ₹${it.value} = ₹${it.value * it.count}`}</Label>
          </g>
        );
      })}
      {step > items.length ? <Label x={VIEW_W / 2} y={VIEW_H - 10} color={SIGNATURE.green} size={16}>{`Total ₹${v.total}`}</Label> : null}
    </g>
  );
}

function GrowingPattern({ v, step, p, palette }: RendererProps) {
  const list = arr<number>(v.list);
  const lo = Math.min(0, ...list), hi = Math.max(1, ...list);
  const bw = (VIEW_W - 40) / list.length;
  const base = 210, scale = 170 / (hi - lo || 1);
  const shownCount = step < 2 ? 1 : step === 2 ? Math.max(1, Math.round(list.length * p)) : list.length;
  return (
    <g>
      <line x1={14} y1={base + lo * scale} x2={VIEW_W - 14} y2={base + lo * scale} stroke={palette.axisLine} />
      {list.map((t, i) => {
        const h = (t - Math.min(0, lo)) * scale;
        return i < shownCount ? (
          <g key={i}>
            <rect x={20 + i * bw + 3} y={base - h + lo * scale} width={bw - 6} height={Math.max(1, h)} fill={i === list.length - 1 && step >= 3 ? SIGNATURE.orange : SIGNATURE.blue} fillOpacity={0.5} />
            <Label x={20 + (i + 0.5) * bw} y={base - h + lo * scale - 6} color={palette.text} size={12}>{String(t)}</Label>
            <text x={20 + (i + 0.5) * bw} y={base + 18} textAnchor="middle" fontSize={10.5} fill={palette.muted}>{`#${i + 1}`}</text>
          </g>
        ) : null;
      })}
      {step >= 1 && list.length > 1 ? <Label x={VIEW_W / 2} y={20} color={SIGNATURE.green} size={13}>{`${n(v, "step") > 0 ? "+" : "−"}${Math.abs(n(v, "step"))} each time`}</Label> : null}
    </g>
  );
}

// ---------------- Fractions, percent, ratio ----------------

function FractionBarRow({ y, parts, filled, color, label, palette }: { y: number; parts: number; filled: number; color: string; label: string; palette: RendererProps["palette"] }) {
  const w = VIEW_W - 120, pw = w / parts;
  const wholes = Math.max(1, Math.ceil(filled / parts));
  return (
    <g>
      {Array.from({ length: wholes }, (_, wi) => (
        <g key={wi}>
          {Array.from({ length: parts }, (_, i) => (
            <rect key={i} x={90 + i * pw} y={y + wi * 30} width={pw} height={26} fill={wi * parts + i < filled ? color : "#f5e6d3"} fillOpacity={wi * parts + i < filled ? 0.6 : 1} stroke={palette.text} strokeWidth={1} />
          ))}
        </g>
      ))}
      <Label x={80} y={y + 18} color={color} anchor="end" size={14}>{label}</Label>
    </g>
  );
}

function FractionOp({ v, step, palette }: RendererProps) {
  const a = n(v, "a"), b = n(v, "b"), c = n(v, "c"), d = n(v, "d"), l = n(v, "lcm");
  const same = step >= 1 && b !== d;
  return (
    <g>
      <FractionBarRow y={40} parts={same ? l : b} filled={same ? n(v, "a2") : a} color={SIGNATURE.blue} label={same ? `${v.a2}/${l}` : `${a}/${b}`} palette={palette} />
      <FractionBarRow y={130} parts={same ? l : d} filled={same ? n(v, "c2") : c} color={SIGNATURE.orange} label={same ? `${v.c2}/${l}` : `${c}/${d}`} palette={palette} />
      {v.result && step >= (b !== d ? 3 : 2) ? <Label x={VIEW_W / 2} y={VIEW_H - 12} color={SIGNATURE.green} size={16}>{`= ${v.result}`}</Label> : null}
    </g>
  );
}

function PercentGrid({ v, step, p, palette }: RendererProps) {
  const pc = n(v, "percent");
  const s = 20, ox = (VIEW_W - 10 * s) / 2, oy = 22;
  const filled = step === 0 ? 0 : step === 1 ? Math.round(pc * p) : pc;
  return (
    <g>
      {Array.from({ length: 100 }, (_, i) => (
        <rect key={i} x={ox + (i % 10) * s} y={oy + Math.floor(i / 10) * s} width={s} height={s} fill={i < filled ? SIGNATURE.blue : "white"} fillOpacity={i < filled ? 0.55 : 1} stroke={palette.gridLine} />
      ))}
      {step >= 2 ? <Label x={ox + 10 * s + 12} y={oy + 30} color={SIGNATURE.blue} anchor="start" size={16}>{`${pc}%`}</Label> : null}
      {step >= 3 ? <Label x={ox + 10 * s + 12} y={oy + 60} color={palette.text} anchor="start">{`${v.num}/${v.den}`}</Label> : null}
      {step >= 4 ? <Label x={ox + 10 * s + 12} y={oy + 90} color={palette.text} anchor="start">{String(v.decimal)}</Label> : null}
    </g>
  );
}

function RatioBar({ v, step, p, palette }: RendererProps) {
  const a = n(v, "a"), b = n(v, "b"), parts = a + b;
  const w = VIEW_W - 60, pw = w / parts;
  return (
    <g>
      {Array.from({ length: parts }, (_, i) => (
        <rect key={i} x={30 + i * pw} y={100} width={pw} height={50} fill={i < a ? SIGNATURE.blue : SIGNATURE.orange} fillOpacity={step >= 1 ? (i < Math.round(parts * (step === 1 ? p : 1)) ? 0.5 : 0.1) : 0.1} stroke={palette.text} />
      ))}
      <Label x={30 + (a * pw) / 2} y={90} color={SIGNATURE.blue}>{`${a} part${a > 1 ? "s" : ""}`}</Label>
      <Label x={30 + a * pw + (b * pw) / 2} y={90} color={SIGNATURE.orange}>{`${b} part${b > 1 ? "s" : ""}`}</Label>
      {v.one !== undefined && step >= 2 ? (
        <>
          {Array.from({ length: parts }, (_, i) => (
            <text key={i} x={30 + (i + 0.5) * pw} y={130} textAnchor="middle" fontSize={12} fill={palette.text}>{String(v.one)}</text>
          ))}
          {step >= 3 ? <Label x={VIEW_W / 2} y={190} color={palette.text}>{`${v.first} : ${v.second}  (total ${v.total})`}</Label> : null}
        </>
      ) : null}
      <Label x={VIEW_W / 2} y={30} color={palette.text} size={16}>{`${a} : ${b}`}</Label>
    </g>
  );
}

// ---------------- Algebra and graphs ----------------

function BalanceEquation({ v, step, p, palette }: RendererProps) {
  const tilt = 0; // a solved equation always balances
  const cx = VIEW_W / 2;
  void p;
  return (
    <g>
      <polygon points={pts([[cx, 150], [cx - 20, 200], [cx + 20, 200]])} fill={palette.muted} />
      <line x1={cx - 150} y1={150 + tilt} x2={cx + 150} y2={150 - tilt} stroke={palette.text} strokeWidth={4} />
      <rect x={cx - 175} y={110} width={110} height={38} rx={6} fill={SIGNATURE.blue} fillOpacity={0.15} stroke={SIGNATURE.blue} />
      <rect x={cx + 65} y={110} width={110} height={38} rx={6} fill={SIGNATURE.orange} fillOpacity={0.15} stroke={SIGNATURE.orange} />
      <Label x={cx - 120} y={134} color={SIGNATURE.blue} size={15}>{String(v.eq).split(" = ")[0]}</Label>
      <Label x={cx + 120} y={134} color={SIGNATURE.orange} size={15}>{String(v.eq).split(" = ")[1]}</Label>
      <Label x={cx} y={30} color={palette.text} size={15}>{String(v.eq)}</Label>
      {step >= 2 ? <Label x={cx} y={235} color={SIGNATURE.green} size={16} >{`${v.var} = ${v.x}`}</Label> : null}
    </g>
  );
}

function GraphAxes({ xr, yr, X, Y, palette }: { xr: [number, number]; yr: [number, number]; X: (x: number) => number; Y: (y: number) => number; palette: RendererProps["palette"] }) {
  const ticks: ReactNode[] = [];
  const stepX = xr[1] - xr[0] > 12 ? 2 : 1;
  for (let x = Math.ceil(xr[0]); x <= xr[1]; x += stepX)
    ticks.push(<g key={`x${x}`}><line x1={X(x)} y1={Y(yr[0])} x2={X(x)} y2={Y(yr[1])} stroke={palette.gridLine} strokeOpacity={0.6} />{x !== 0 ? <text x={X(x)} y={Y(0) + 13} fontSize={10} textAnchor="middle" fill={palette.muted}>{x}</text> : null}</g>);
  const stepY = Math.max(1, Math.ceil((yr[1] - yr[0]) / 10));
  for (let y = Math.ceil(yr[0] / stepY) * stepY; y <= yr[1]; y += stepY)
    ticks.push(<g key={`y${y}`}><line x1={X(xr[0])} y1={Y(y)} x2={X(xr[1])} y2={Y(y)} stroke={palette.gridLine} strokeOpacity={0.6} />{y !== 0 ? <text x={X(0) - 5} y={Y(y) + 3} fontSize={10} textAnchor="end" fill={palette.muted}>{y}</text> : null}</g>);
  return (
    <g>
      {ticks}
      <line x1={X(xr[0])} y1={Y(0)} x2={X(xr[1])} y2={Y(0)} stroke={palette.axisLine} strokeWidth={1.5} />
      <line x1={X(0)} y1={Y(yr[0])} x2={X(0)} y2={Y(yr[1])} stroke={palette.axisLine} strokeWidth={1.5} />
    </g>
  );
}

function FunctionGraph({ v, step, p, palette }: RendererProps) {
  const curves = arr<string[]>(v.curves).map((k) => k.map(num));
  const f = (k: number[], x: number) => k.reduce((acc, co, i) => acc + co * x ** (k.length - 1 - i), 0);
  const xr: [number, number] = [-6, 6];
  let lo = Infinity, hi = -Infinity;
  for (const k of curves) for (let x = -3; x <= 3; x += 0.5) { const y = f(k, x); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const yr: [number, number] = [Math.min(-2, Math.floor(lo) - 1), Math.max(2, Math.ceil(hi) + 1)];
  const X = (x: number) => 30 + ((x - xr[0]) / (xr[1] - xr[0])) * (VIEW_W - 60);
  const Y = (y: number) => 20 + ((yr[1] - y) / (yr[1] - yr[0])) * (VIEW_H - 40);
  const colors = [SIGNATURE.blue, SIGNATURE.red];
  const drawn = reveal(step, 2, p);
  return (
    <g>
      <GraphAxes xr={xr} yr={yr} X={X} Y={Y} palette={palette} />
      {curves.map((k, ci) => {
        const path: string[] = [];
        const x0 = xr[0], x1 = xr[0] + (xr[1] - xr[0]) * drawn;
        for (let x = x0; x <= x1 + 1e-9; x += 0.1) {
          const y = f(k, x);
          if (y < yr[0] - 5 || y > yr[1] + 5) continue;
          path.push(`${path.length ? "L" : "M"} ${X(x).toFixed(1)} ${Y(y).toFixed(1)}`);
        }
        return (
          <g key={ci}>
            {drawn > 0 ? <path d={path.join(" ")} fill="none" stroke={colors[ci]} strokeWidth={2.5} /> : null}
            {step >= 1
              ? [-2, -1, 0, 1, 2].map((x) => <circle key={x} cx={X(x)} cy={Y(f(k, x))} r={4} fill={colors[ci]} />)
              : null}
          </g>
        );
      })}
      {step >= 3 && arr<string>(v.roots).length
        ? arr<string>(v.roots).map((r) => <circle key={r} cx={X(num(r))} cy={Y(0)} r={7} fill="none" stroke={SIGNATURE.green} strokeWidth={3} />)
        : null}
      {step >= 3 && Array.isArray(v.meet) ? <circle cx={X(num(v.meet[0]))} cy={Y(num(v.meet[1]))} r={7} fill="none" stroke={SIGNATURE.green} strokeWidth={3} /> : null}
      <Label x={VIEW_W - 12} y={20} color={colors[0]} anchor="end" size={13}>{String(arr<string>(v.names)[0] ?? "")}</Label>
      {curves.length > 1 ? <Label x={VIEW_W - 12} y={38} color={colors[1]} anchor="end" size={13}>{String(arr<string>(v.names)[1])}</Label> : null}
    </g>
  );
}

// ---------------- Geometry ----------------

function AngleSumTriangle({ v, step, p, palette }: RendererProps) {
  const A = n(v, "A"), B = n(v, "B"), C = n(v, "C");
  const rad = (d: number) => (d * Math.PI) / 180;
  const base = 235;
  // Shrink the base until the apex stays clear of the straight line the corners fly to (y ≈ 40).
  let half = 130;
  while (half > 40 && (2 * half) / (1 / Math.tan(rad(A)) + 1 / Math.tan(rad(B))) > 150) half -= 5;
  const ax = VIEW_W / 2 - half, bx = VIEW_W / 2 + half;
  // Apex from angles A and B on base AB.
  const tA = Math.tan(rad(A)), tB = Math.tan(rad(B));
  const cxp = (bx * tB + ax * tA) / (tA + tB);
  const cyp = base - (cxp - ax) * tA;
  const fly = reveal(step, 2, p);
  const lineY = 50, mid = VIEW_W / 2;
  const wedge = (x: number, y: number, start: number, sweep: number, color: string, label: string) => {
    const r = 26;
    const a0 = rad(start), a1 = rad(start + sweep);
    return (
      <g>
        <path d={`M ${x} ${y} L ${x + r * Math.cos(a0)} ${y - r * Math.sin(a0)} A ${r} ${r} 0 0 0 ${x + r * Math.cos(a1)} ${y - r * Math.sin(a1)} Z`} fill={color} fillOpacity={0.45} stroke={color} />
        <text x={x + (r + 12) * Math.cos(rad(start + sweep / 2))} y={y - (r + 12) * Math.sin(rad(start + sweep / 2)) + 4} fontSize={11} textAnchor="middle" fill={color}>{label}</text>
      </g>
    );
  };
  const pos = (from: [number, number], to: [number, number]) => [lerp(from[0], to[0], fly), lerp(from[1], to[1], fly)];
  const [pAx, pAy] = pos([ax, base], [mid, lineY]);
  const [pBx, pBy] = pos([bx, base], [mid, lineY]);
  const [pCx, pCy] = pos([cxp, cyp], [mid, lineY]);
  return (
    <g>
      <polygon points={pts([[ax, base], [bx, base], [cxp, cyp]])} fill={SIGNATURE.blue} fillOpacity={0.08} stroke={palette.text} strokeWidth={2} />
      {step >= 3 ? <line x1={mid - 120} y1={lineY} x2={mid + 120} y2={lineY} stroke={palette.text} strokeWidth={2} /> : null}
      {step >= 1 ? (
        <>
          {/* Each corner turns from its place in the triangle to its place on the line: B, then C, then A. */}
          {wedge(pAx, pAy, lerp(0, 180 - A, fly), A, SIGNATURE.blue, `${A}°`)}
          {wedge(pBx, pBy, lerp(180 - B, 0, fly), B, SIGNATURE.orange, `${B}°`)}
          {wedge(pCx, pCy, lerp(180 + A, B, fly), C, SIGNATURE.green, step >= 4 ? `${C}°` : "?")}
        </>
      ) : (
        <>
          <Label x={ax + 30} y={base - 8} color={SIGNATURE.blue} size={12}>{`${A}°`}</Label>
          <Label x={bx - 30} y={base - 8} color={SIGNATURE.orange} size={12}>{`${B}°`}</Label>
          <Label x={cxp} y={cyp + 30} color={SIGNATURE.green} size={12}>?</Label>
        </>
      )}
      {step >= 3 ? <Label x={mid + 120} y={lineY + 18} color={palette.muted} size={12} anchor="end">straight line = 180°</Label> : null}
    </g>
  );
}

function ParallelAngles({ v, step, palette }: RendererProps) {
  const a = n(v, "angle");
  const rad = (a * Math.PI) / 180;
  const y1 = 80, y2 = 180;
  const dx = (y2 - y1) / Math.tan(rad);
  // Upper crossing to the right of the lower one, so the marked angle at each crossing is `a`.
  const x1 = VIEW_W / 2 + dx / 2, x2 = VIEW_W / 2 - dx / 2;
  const L = 200 / Math.sin(rad);
  const tx = (y: number) => x1 + ((y1 - y) / (y1 - y2)) * (x2 - x1);
  const arc = (x: number, y: number, s0: number, sweep: number, color: string, label: string, show: boolean) => {
    if (!show) return null;
    const r = 22, A0 = (s0 * Math.PI) / 180, A1 = ((s0 + sweep) * Math.PI) / 180;
    return (
      <g>
        <path d={`M ${x} ${y} L ${x + r * Math.cos(A0)} ${y - r * Math.sin(A0)} A ${r} ${r} 0 0 0 ${x + r * Math.cos(A1)} ${y - r * Math.sin(A1)} Z`} fill={color} fillOpacity={0.4} stroke={color} />
        <text x={x + 34 * Math.cos((A0 + A1) / 2)} y={y - 34 * Math.sin((A0 + A1) / 2) + 4} fontSize={11} textAnchor="middle" fill={color}>{label}</text>
      </g>
    );
  };
  void L;
  return (
    <g>
      <line x1={20} y1={y1} x2={VIEW_W - 20} y2={y1} stroke={palette.text} strokeWidth={2} />
      <line x1={20} y1={y2} x2={VIEW_W - 20} y2={y2} stroke={palette.text} strokeWidth={2} />
      <line x1={tx(20)} y1={20} x2={tx(240)} y2={240} stroke={SIGNATURE.purple} strokeWidth={2} />
      {arc(x2, y2, 0, a, SIGNATURE.blue, `${a}°`, step >= 1)}
      {arc(x1, y1, 0, a, SIGNATURE.blue, `${a}°`, step >= 2)}
      {arc(x1, y1, 180, a, SIGNATURE.orange, `${a}°`, step >= 3)}
      {arc(x1, y1, 180 + a, 180 - a, SIGNATURE.green, `${v.other}°`, step >= 4)}
    </g>
  );
}

function PythagorasSquares({ v, step, p, palette }: RendererProps) {
  const a = n(v, "a"), b = n(v, "b");
  const c = Math.hypot(a, b);
  const total = a + b + c;
  const s = Math.min(200 / (a + b + Math.max(a, b)), 130 / total * 1.6);
  const O: [number, number] = [150, 150];
  const A: [number, number] = [O[0] + b * s, O[1]];
  const B: [number, number] = [O[0], O[1] - a * s];
  const sq = (P: [number, number], Q: [number, number], color: string, show: number, label: string) => {
    if (show <= 0) return null;
    const dx = Q[0] - P[0], dy = Q[1] - P[1];
    const R: [number, number] = [Q[0] - dy, Q[1] + dx], S: [number, number] = [P[0] - dy, P[1] + dx];
    return (
      <g opacity={show}>
        <polygon points={pts([P, Q, R, S])} fill={color} fillOpacity={0.3} stroke={color} />
        <Label x={(P[0] + R[0]) / 2} y={(P[1] + R[1]) / 2 + 4} color={color} size={12}>{label}</Label>
      </g>
    );
  };
  return (
    <g>
      {sq(B, O, SIGNATURE.blue, reveal(step, 1, p), String(v.a2))}
      {sq(O, A, SIGNATURE.orange, reveal(step, 2, p), String(v.b2))}
      {sq(A, B, SIGNATURE.green, reveal(step, 3, p), String(v.c2))}
      <polygon points={pts([O, A, B])} fill="white" stroke={palette.text} strokeWidth={2} />
      <rect x={O[0]} y={O[1] - 10} width={10} height={10} fill="none" stroke={palette.text} />
      <Label x={O[0] - 10} y={(O[1] + B[1]) / 2} color={palette.text} anchor="end" size={12}>{String(a)}</Label>
      <Label x={(O[0] + A[0]) / 2} y={O[1] + 16} color={palette.text} size={12}>{String(b)}</Label>
      {step >= 4 ? <Label x={VIEW_W - 14} y={24} color={SIGNATURE.green} anchor="end" size={14}>{`c = ${v.c}`}</Label> : null}
    </g>
  );
}

function CircleSectors({ v, step, p, palette }: RendererProps) {
  const k = n(v, "pieces");
  const R = 70;
  const move = reveal(step, 1, p);
  const sweep = (2 * Math.PI) / k;
  const arcLen = R * sweep;
  const cxC = 110, cyC = 130;
  const rowX0 = 200 - (k / 2) * arcLen / 2;
  const wedges: ReactNode[] = [];
  for (let i = 0; i < k; i++) {
    const up = i % 2 === 0;
    // Start: slice in the circle. End: tip up/down in a row.
    const a0 = i * sweep - Math.PI / 2;
    const startTip: [number, number] = [cxC, cyC];
    const endTip: [number, number] = [rowX0 + (i / 2) * arcLen + arcLen / 2, up ? 95 : 95 + R];
    const tip = [lerp(startTip[0], endTip[0] + (VIEW_W / 2 - cxC) * 0, move), lerp(startTip[1], endTip[1], move)];
    const rot = lerp(a0 + sweep / 2, up ? Math.PI / 2 : -Math.PI / 2, move);
    const x1 = tip[0] + R * Math.cos(rot - sweep / 2), y1 = tip[1] + R * Math.sin(rot - sweep / 2);
    const x2 = tip[0] + R * Math.cos(rot + sweep / 2), y2 = tip[1] + R * Math.sin(rot + sweep / 2);
    wedges.push(
      <path key={i} d={`M ${tip[0]} ${tip[1]} L ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2} Z`} fill={up ? SIGNATURE.blue : SIGNATURE.orange} fillOpacity={0.45} stroke="white" strokeWidth={1} />,
    );
  }
  return (
    <g>
      {wedges}
      {step >= 3 ? (
        <>
          <Label x={rowX0 + (k / 4) * arcLen} y={88} color={palette.text} size={12}>πr</Label>
          <Label x={rowX0 - 10} y={95 + R / 2} color={palette.text} anchor="end" size={12}>r</Label>
        </>
      ) : null}
      {step >= 4 ? <Label x={VIEW_W / 2} y={VIEW_H - 14} color={SIGNATURE.green} size={14}>{`Area = πr² = ${v.area}`}</Label> : null}
    </g>
  );
}

function CuboidCubes({ v, step, p, palette }: RendererProps) {
  const L = n(v, "length"), B = n(v, "breadth"), H = n(v, "height");
  const s = Math.min(30, 220 / (L + B * 0.6 + H));
  const ox = 120, oy = 220;
  const iso = (x: number, y: number, z: number): [number, number] => [ox + x * s + y * s * 0.55, oy - z * s - y * s * 0.45];
  const layers = step < 1 ? 0 : step === 1 ? 1 : step === 2 ? Math.max(1, Math.round(H * p)) : H;
  const cubes: ReactNode[] = [];
  for (let z = 0; z < layers; z++)
    for (let y = B - 1; y >= 0; y--)
      for (let x = 0; x < L; x++) {
        const f = [iso(x, y, z), iso(x + 1, y, z), iso(x + 1, y, z + 1), iso(x, y, z + 1)] as [number, number][];
        const top = [iso(x, y, z + 1), iso(x + 1, y, z + 1), iso(x + 1, y + 1, z + 1), iso(x, y + 1, z + 1)] as [number, number][];
        const side = [iso(x + 1, y, z), iso(x + 1, y + 1, z), iso(x + 1, y + 1, z + 1), iso(x + 1, y, z + 1)] as [number, number][];
        cubes.push(
          <g key={`${x}${y}${z}`}>
            <polygon points={pts(f)} fill={SIGNATURE.blue} fillOpacity={0.55} stroke="white" />
            <polygon points={pts(top)} fill={SIGNATURE.blue} fillOpacity={0.3} stroke="white" />
            <polygon points={pts(side)} fill={SIGNATURE.blue} fillOpacity={0.75} stroke="white" />
          </g>,
        );
      }
  const box = [iso(0, 0, 0), iso(L, 0, 0), iso(L, 0, H), iso(0, 0, H)] as [number, number][];
  return (
    <g>
      <polygon points={pts(box)} fill="none" stroke={palette.muted} strokeDasharray="4 3" />
      {cubes}
      {step >= 1 ? <Label x={VIEW_W - 14} y={24} color={palette.text} anchor="end" size={13}>{`1 layer = ${v.layer}`}</Label> : null}
      {step >= 3 ? <Label x={VIEW_W - 14} y={44} color={SIGNATURE.green} anchor="end" size={14}>{`${v.layer} × ${H} = ${v.volume}`}</Label> : null}
    </g>
  );
}

function CoordinatePoints({ v, step, p, palette }: RendererProps) {
  const points = arr<{ name: string; x: number; y: number }>(v.points);
  const m = Math.max(5, ...points.flatMap((q) => [Math.abs(q.x), Math.abs(q.y)])) + 1;
  const X = (x: number) => VIEW_W / 2 + (x / m) * 120 * 1.5;
  const Y = (y: number) => VIEW_H / 2 - (y / m) * 115;
  return (
    <g>
      <GraphAxes xr={[-m, m]} yr={[-m, m]} X={X} Y={Y} palette={palette} />
      {points.map((q, i) => {
        const shown = reveal(step, i + 1, p);
        if (shown <= 0) return null;
        const px = lerp(0, q.x, Math.min(1, shown * 2)), py = shown > 0.5 ? lerp(0, q.y, (shown - 0.5) * 2) : 0;
        return (
          <g key={i}>
            <path d={`M ${X(0)} ${Y(0)} L ${X(px)} ${Y(0)} L ${X(px)} ${Y(py)}`} fill="none" stroke={SIGNATURE.orange} strokeDasharray="4 3" />
            <circle cx={X(px)} cy={Y(py)} r={6} fill={SIGNATURE.blue} />
            {shown >= 1 ? <Label x={X(q.x) + 10} y={Y(q.y) - 8} color={SIGNATURE.blue} anchor="start" size={12}>{`${q.name}(${q.x}, ${q.y})`}</Label> : null}
          </g>
        );
      })}
      {v.distance && step > points.length && points.length >= 2 ? (
        <line x1={X(points[0].x)} y1={Y(points[0].y)} x2={X(points[1].x)} y2={Y(points[1].y)} stroke={SIGNATURE.green} strokeWidth={2.5} />
      ) : null}
    </g>
  );
}

function TrigRatios({ v, step, palette }: RendererProps) {
  const o = n(v, "opposite"), a = n(v, "adjacent");
  const s = Math.min(240 / a, 170 / o);
  const A: [number, number] = [70, 220], B: [number, number] = [70 + a * s, 220], C: [number, number] = [70 + a * s, 220 - o * s];
  const hi = (k: string) => (step === 2 && (k === "o" || k === "h")) || (step === 3 && (k === "a" || k === "h")) || (step === 4 && (k === "o" || k === "a"));
  return (
    <g>
      <polygon points={pts([A, B, C])} fill={SIGNATURE.blue} fillOpacity={0.08} />
      <line x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} stroke={hi("a") ? SIGNATURE.orange : palette.text} strokeWidth={hi("a") ? 4 : 2} />
      <line x1={B[0]} y1={B[1]} x2={C[0]} y2={C[1]} stroke={hi("o") ? SIGNATURE.red : palette.text} strokeWidth={hi("o") ? 4 : 2} />
      <line x1={A[0]} y1={A[1]} x2={C[0]} y2={C[1]} stroke={hi("h") ? SIGNATURE.green : palette.text} strokeWidth={hi("h") ? 4 : 2} />
      <rect x={B[0] - 10} y={B[1] - 10} width={10} height={10} fill="none" stroke={palette.text} />
      <Label x={A[0] + 34} y={A[1] - 6} color={palette.text} size={12}>θ</Label>
      <Label x={(A[0] + B[0]) / 2} y={A[1] + 18} color={SIGNATURE.orange} size={12}>{`adjacent ${a}`}</Label>
      <Label x={B[0] + 8} y={(B[1] + C[1]) / 2} color={SIGNATURE.red} anchor="start" size={12}>{`opposite ${o}`}</Label>
      {step >= 1 ? <Label x={(A[0] + C[0]) / 2 - 16} y={(A[1] + C[1]) / 2 - 8} color={SIGNATURE.green} anchor="end" size={12}>{`hyp ${v.hyp}`}</Label> : null}
    </g>
  );
}

function ExponentRepeat({ v, step, p, palette }: RendererProps) {
  const b = n(v, "base"), k = n(v, "power");
  const shown = step === 0 ? 0 : step === 1 ? Math.round(k * p) : k;
  return (
    <g>
      <Label x={VIEW_W / 2} y={40} color={SIGNATURE.blue} size={22}>{`${b}^${k}`}</Label>
      {Array.from({ length: k }, (_, i) => (
        <g key={i} opacity={i < shown ? 1 : 0.15}>
          <rect x={VIEW_W / 2 - (k * 50) / 2 + i * 50 + 4} y={100} width={36} height={36} rx={6} fill={SIGNATURE.orange} fillOpacity={0.25} stroke={SIGNATURE.orange} />
          <text x={VIEW_W / 2 - (k * 50) / 2 + i * 50 + 22} y={124} textAnchor="middle" fontSize={16} fill={palette.text}>{b}</text>
          {i < k - 1 ? <text x={VIEW_W / 2 - (k * 50) / 2 + i * 50 + 47} y={124} textAnchor="middle" fontSize={14} fill={palette.muted}>×</text> : null}
        </g>
      ))}
      {k === 0 && step >= 1 ? <Label x={VIEW_W / 2} y={124} color={palette.text} size={16}>anything⁰ = 1</Label> : null}
      {step >= 1 ? <Label x={VIEW_W / 2} y={180} color={SIGNATURE.green} size={18}>{`= ${v.value}`}</Label> : null}
      {step >= 3 ? <Label x={VIEW_W / 2} y={220} color={palette.muted} size={12}>{`× ${b} again → ${v.next}`}</Label> : null}
    </g>
  );
}

function BarChart({ v, step, p, palette }: RendererProps) {
  const labels = arr<string>(v.labels), vals = arr<string>(v.values).map(Number);
  const hi = Math.max(1, ...vals);
  const bw = (VIEW_W - 60) / vals.length;
  const base = 215, H = 170;
  const grow = step === 0 ? p : 1;
  const mean = num(v.mean), median = num(v.median);
  const modes = arr<string>(v.modes).map(Number);
  return (
    <g>
      <line x1={40} y1={base} x2={VIEW_W - 14} y2={base} stroke={palette.axisLine} />
      {vals.map((x, i) => {
        const h = (x / hi) * H * grow;
        const isMode = step >= 4 && modes.includes(x);
        const isTop = step === 1 && x === hi;
        return (
          <g key={i}>
            <rect x={44 + i * bw + 4} y={base - h} width={bw - 8} height={h} fill={isMode || isTop ? SIGNATURE.orange : SIGNATURE.blue} fillOpacity={0.55} />
            <text x={44 + (i + 0.5) * bw} y={base - h - 5} textAnchor="middle" fontSize={11} fill={palette.text}>{x}</text>
            <text x={44 + (i + 0.5) * bw} y={base + 14} textAnchor="middle" fontSize={10.5} fill={palette.muted}>{labels[i]}</text>
          </g>
        );
      })}
      {step >= 2 ? (
        <g>
          <line x1={40} y1={base - (mean / hi) * H} x2={VIEW_W - 14} y2={base - (mean / hi) * H} stroke={SIGNATURE.green} strokeWidth={2} strokeDasharray="6 4" />
          <Label x={VIEW_W - 16} y={base - (mean / hi) * H - 6} color={SIGNATURE.green} anchor="end" size={12}>{`mean ${v.mean}`}</Label>
        </g>
      ) : null}
      {step >= 3 ? <Label x={50} y={22} color={SIGNATURE.purple} anchor="start" size={12}>{`median ${median}`}</Label> : null}
    </g>
  );
}

// ---------------- Formula ----------------

function ShapeGlyph({ shape, values, palette }: { shape: string; values: RendererProps["v"]; palette: RendererProps["palette"] }) {
  const g = (k: string) => (values[k] !== undefined ? String(values[k]) : "");
  const c = SIGNATURE.blue;
  const t = (x: number, y: number, s: string) => <Label x={x} y={y} color={palette.text} size={11}>{s}</Label>;
  switch (shape) {
    case "rectangle":
    case "square":
      return <g><rect x={20} y={70} width={110} height={70} fill={c} fillOpacity={0.15} stroke={c} />{t(75, 156, g("l") || g("a"))}{t(146, 108, g("w") || g("a"))}</g>;
    case "triangle":
    case "right_triangle":
      return <g><polygon points="20,150 140,150 60,60" fill={c} fillOpacity={0.15} stroke={c} />{shape === "triangle" && g("h") ? <line x1={60} y1={60} x2={60} y2={150} stroke={SIGNATURE.red} strokeDasharray="4 3" /> : null}{t(80, 166, g("b") || g("a"))}{g("h") ? t(72, 110, g("h")) : null}</g>;
    case "parallelogram":
    case "rhombus":
    case "trapezium":
    case "quadrilateral":
      return <g><polygon points="20,150 120,150 145,80 45,80" fill={c} fillOpacity={0.15} stroke={c} />{t(70, 166, g("b") || g("a") || g("d"))}{g("h") ? t(52, 118, g("h")) : null}</g>;
    case "circle":
    case "sector":
      return <g><circle cx={80} cy={110} r={50} fill={c} fillOpacity={0.15} stroke={c} /><line x1={80} y1={110} x2={130} y2={110} stroke={SIGNATURE.red} />{t(105, 104, g("r"))}</g>;
    case "cube":
    case "cuboid":
      return <g><polygon points="20,150 110,150 110,80 20,80" fill={c} fillOpacity={0.2} stroke={c} /><polygon points="20,80 50,55 140,55 110,80" fill={c} fillOpacity={0.1} stroke={c} /><polygon points="110,150 140,125 140,55 110,80" fill={c} fillOpacity={0.3} stroke={c} />{t(65, 166, g("l") || g("a"))}</g>;
    case "cylinder":
    case "cone":
    case "sphere":
      return shape === "sphere" ? <g><circle cx={80} cy={105} r={50} fill={c} fillOpacity={0.15} stroke={c} /><ellipse cx={80} cy={105} rx={50} ry={14} fill="none" stroke={c} strokeDasharray="4 3" />{t(80, 100, `r ${g("r")}`)}</g>
        : shape === "cone" ? <g><polygon points="30,150 130,150 80,55" fill={c} fillOpacity={0.15} stroke={c} /><ellipse cx={80} cy={150} rx={50} ry={12} fill={c} fillOpacity={0.1} stroke={c} />{t(105, 168, `r ${g("r")}`)}</g>
        : <g><rect x={30} y={65} width={100} height={85} fill={c} fillOpacity={0.15} stroke="none" /><ellipse cx={80} cy={65} rx={50} ry={12} fill={c} fillOpacity={0.25} stroke={c} /><ellipse cx={80} cy={150} rx={50} ry={12} fill="none" stroke={c} /><line x1={30} y1={65} x2={30} y2={150} stroke={c} /><line x1={130} y1={65} x2={130} y2={150} stroke={c} />{t(80, 172, `r ${g("r")}, h ${g("h")}`)}</g>;
    default:
      return null;
  }
}

function FormulaScene({ v, step, p, palette }: RendererProps) {
  const shape = String(v.shape ?? "none");
  const hasShape = !["none", "money", "percent", "ap", "points", "motion", "force", "pressure", "density", "work", "energy", "circuit", "lens", "wave"].includes(shape);
  const x0 = hasShape ? 170 : 24;
  const lines = [
    { at: 0, text: `Find: ${String(v.resultName ?? "")}`, color: palette.muted, size: 13 },
    { at: 1, text: String(v.formulaText ?? ""), color: SIGNATURE.purple, size: 15 },
    { at: 2, text: `= ${String(v.sub ?? "")}`, color: palette.text, size: 14 },
    { at: 3, text: `= ${String(v.result ?? "")} ${String(v.resultUnit ?? "")}`, color: SIGNATURE.green, size: 18 },
  ];
  const usesPi = Boolean(v.usesPi);
  return (
    <g>
      {hasShape ? <ShapeGlyph shape={shape} values={v} palette={palette} /> : null}
      {lines.map((ln, i) => {
        const at = ln.at + (usesPi && ln.at >= 2 ? 1 : 0);
        const shown = reveal(step, at, p);
        return (
          <text key={i} x={x0} y={60 + i * 42} fontSize={ln.size} fontWeight={i === 3 ? 700 : 500} fill={ln.color} opacity={0.08 + 0.92 * shown}>
            {ln.text.length > 40 ? ln.text.slice(0, 40) + "…" : ln.text}
          </text>
        );
      })}
      {usesPi ? <text x={x0} y={235} fontSize={11} fill={palette.muted}>{`π = ${String(v.piText ?? "22/7")}`}</text> : null}
    </g>
  );
}

export const MATHS_RENDERERS = {
  place_value_blocks: PlaceValue,
  array_multiply: ArrayMultiply,
  equal_share: EqualShare,
  measure_compare: MeasureCompare,
  clock_time: ClockTime,
  money_count: MoneyCount,
  growing_pattern: GrowingPattern,
  fraction_op: FractionOp,
  percent_grid: PercentGrid,
  ratio_bar: RatioBar,
  balance_equation: BalanceEquation,
  function_graph: FunctionGraph,
  angle_sum_triangle: AngleSumTriangle,
  parallel_angles: ParallelAngles,
  pythagoras_squares: PythagorasSquares,
  circle_sectors: CircleSectors,
  cuboid_cubes: CuboidCubes,
  coordinate_points: CoordinatePoints,
  trig_ratios: TrigRatios,
  exponent_repeat: ExponentRepeat,
  bar_chart: BarChart,
  formula: FormulaScene,
};
