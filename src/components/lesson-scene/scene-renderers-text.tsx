/**
 * Word-based scenes (mostly Science/EVS): process and cycle diagrams, food chains, sorting,
 * side-by-side comparisons, and parts with their jobs. Every label comes from the lesson text
 * (checked on the server); these renderers only lay the words out and reveal them step by step.
 */
import type { ReactNode } from "react";
import { SIGNATURE } from "@/components/math-lesson/design-tokens";
import { Label, VIEW_H, VIEW_W, reveal, type RendererProps } from "./scene-renderers";

type Node = { label: string; note?: string };

/** Split a label into at most 3 short lines for a box. */
export function wrap(text: string, max = 14): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/)) {
    if ((line + " " + w).trim().length > max && line) {
      out.push(line);
      line = w;
    } else line = (line + " " + w).trim();
  }
  if (line) out.push(line);
  return out.slice(0, 3);
}

function Box({ x, y, w, h, text, color, opacity = 1, bold = false, textColor }: {
  x: number; y: number; w: number; h: number; text: string; color: string; opacity?: number; bold?: boolean; textColor: string;
}) {
  const lines = wrap(text, Math.max(8, Math.floor(w / 7.5)));
  return (
    <g opacity={opacity}>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={10} fill={color} fillOpacity={0.14} stroke={color} strokeWidth={bold ? 2.5 : 1.5} />
      {lines.map((ln, i) => (
        <text key={i} x={x} y={y + (i - (lines.length - 1) / 2) * 14 + 4} textAnchor="middle" fontSize={12.5} fontWeight={bold ? 600 : 500} fill={textColor}>
          {ln}
        </text>
      ))}
    </g>
  );
}

function Arrow({ x1, y1, x2, y2, color, shown = 1, curve = 0 }: {
  x1: number; y1: number; x2: number; y2: number; color: string; shown?: number; curve?: number;
}) {
  if (shown <= 0) return null;
  const mx = (x1 + x2) / 2 - (y2 - y1) * curve;
  const my = (y1 + y2) / 2 + (x2 - x1) * curve;
  const ex = x1 + (x2 - x1) * shown;
  const ey = y1 + (y2 - y1) * shown;
  const d = curve ? `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}` : `M ${x1} ${y1} L ${ex} ${ey}`;
  const ang = Math.atan2(y2 - (curve ? my : y1), x2 - (curve ? mx : x1));
  const hx = curve ? x2 : ex, hy = curve ? y2 : ey;
  return (
    <g opacity={curve ? shown : 1}>
      <path d={d} fill="none" stroke={color} strokeWidth={2} />
      {shown >= 0.98 || curve ? (
        <polygon
          points={`${hx},${hy} ${hx - 9 * Math.cos(ang - 0.4)},${hy - 9 * Math.sin(ang - 0.4)} ${hx - 9 * Math.cos(ang + 0.4)},${hy - 9 * Math.sin(ang + 0.4)}`}
          fill={color}
        />
      ) : null}
    </g>
  );
}

/** Point where the line from (cx,cy) toward (tx,ty) leaves a w×h box centred at (cx,cy). */
function edge(cx: number, cy: number, tx: number, ty: number, w: number, h: number): [number, number] {
  const dx = tx - cx, dy = ty - cy;
  const s = Math.min(Math.abs((w / 2 + 4) / (dx || 1e-9)), Math.abs((h / 2 + 4) / (dy || 1e-9)));
  return [cx + dx * s, cy + dy * s];
}

export function ProcessSteps({ v, step, p, palette }: RendererProps) {
  const nodes = (v.nodes as unknown as Node[]) ?? [];
  const kind = String(v.kind);
  const k = nodes.length;
  let pos: [number, number][];
  let bw = 96, bh = 46;
  if (kind === "cycle") {
    const R = 88;
    pos = nodes.map((_, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / k;
      return [VIEW_W / 2 + R * 1.45 * Math.cos(a), VIEW_H / 2 + 6 + R * Math.sin(a)];
    });
    bw = k > 5 ? 84 : 96;
  } else if (k <= 4) {
    bw = Math.min(96, (VIEW_W - 30) / k - 18);
    pos = nodes.map((_, i) => [((i + 0.5) * VIEW_W) / k, VIEW_H / 2]);
  } else {
    const top = Math.ceil(k / 2);
    bw = 80;
    pos = nodes.map((_, i) =>
      i < top ? [((i + 0.5) * VIEW_W) / top, 80] : [VIEW_W - ((i - top + 0.5) * VIEW_W) / (k - top), 190],
    );
  }
  const chain = kind === "chain";
  // Process/cycle: step i shows node i. Chain: step 0 shows all nodes, step i draws arrow i.
  const nodeShown = (i: number) => (chain ? 1 : reveal(step, i, p));
  const arrowShown = (i: number) => (chain ? reveal(step, i + 1, p) : reveal(step, i + 1, p));
  const arrows: ReactNode[] = [];
  const links = kind === "cycle" ? k : k - 1;
  for (let i = 0; i < links; i++) {
    const a = pos[i], b = pos[(i + 1) % k];
    const [x1, y1] = edge(a[0], a[1], b[0], b[1], bw, bh);
    const [x2, y2] = edge(b[0], b[1], a[0], a[1], bw, bh);
    const shown = kind === "cycle" && i === k - 1 ? reveal(step, k, p) : arrowShown(i);
    arrows.push(<Arrow key={i} x1={x1} y1={y1} x2={x2} y2={y2} color={chain ? SIGNATURE.green : SIGNATURE.blue} shown={shown} />);
  }
  return (
    <g>
      {arrows}
      {nodes.map((nd, i) => (
        <Box key={i} x={pos[i][0]} y={pos[i][1]} w={bw} h={bh} text={nd.label}
          color={chain ? SIGNATURE.green : kind === "cycle" ? SIGNATURE.blue : SIGNATURE.purple}
          opacity={0.15 + 0.85 * nodeShown(i)} bold={!chain && step === i} textColor={palette.text} />
      ))}
      {kind === "cycle" && step >= k ? <Label x={VIEW_W / 2} y={VIEW_H / 2 + 10} color={SIGNATURE.blue} size={13}>round and round</Label> : null}
    </g>
  );
}

export function SortGroups({ v, step, p, palette }: RendererProps) {
  const groups = (v.groups as unknown as { name: string; items: string[] }[]) ?? [];
  // Which caption sends which chunk of items to its group (same chunking as the server: 5 per caption).
  const chunks: { g: number; items: string[] }[] = [];
  groups.forEach((g, gi) => {
    for (let i = 0; i < g.items.length; i += 5) chunks.push({ g: gi, items: g.items.slice(i, i + 5) });
  });
  const colW = VIEW_W / groups.length;
  const colors = [SIGNATURE.blue, SIGNATURE.orange, SIGNATURE.green, SIGNATURE.purple];
  const placed = new Map<string, number>();
  chunks.forEach((ch, ci) => {
    if (reveal(step, ci + 1, p) > 0.5) ch.items.forEach((it) => placed.set(it, ch.g));
  });
  const pile = groups.flatMap((g) => g.items).filter((it) => !placed.has(it));
  return (
    <g>
      {groups.map((g, gi) => (
        <g key={gi}>
          <rect x={gi * colW + 6} y={70} width={colW - 12} height={VIEW_H - 76} rx={10} fill={colors[gi]} fillOpacity={0.08} stroke={colors[gi]} />
          <Label x={gi * colW + colW / 2} y={90} color={colors[gi]} size={13}>{g.name}</Label>
          {g.items.filter((it) => placed.get(it) === gi).map((it, j) => (
            <g key={it}>
              <rect x={gi * colW + 14} y={100 + j * 19} width={colW - 28} height={16} rx={8} fill={colors[gi]} fillOpacity={0.22} />
              <text x={gi * colW + colW / 2} y={112 + j * 19} textAnchor="middle" fontSize={11.5} fill={palette.text}>{it}</text>
            </g>
          ))}
        </g>
      ))}
      {pile.map((it, j) => {
        const per = Math.min(pile.length, 5);
        const row = Math.floor(j / 5), col = j % 5;
        return (
          <g key={it}>
            <rect x={(col + 0.5) * (VIEW_W / per) - 36} y={6 + row * 22} width={72} height={18} rx={9} fill={palette.gridLine} />
            <text x={(col + 0.5) * (VIEW_W / per)} y={19 + row * 22} textAnchor="middle" fontSize={11} fill={palette.text}>{it}</text>
          </g>
        );
      })}
    </g>
  );
}

export function CompareTwo({ v, step, p, palette }: RendererProps) {
  const rows = (v.rows as unknown as { aspect: string; left: string; right: string }[]) ?? [];
  const rh = Math.min(36, (VIEW_H - 50) / Math.max(1, rows.length));
  const cx = [70, 205, 335];
  return (
    <g>
      <Label x={cx[1]} y={24} color={SIGNATURE.blue} size={14}>{String(v.left)}</Label>
      <Label x={cx[2]} y={24} color={SIGNATURE.orange} size={14}>{String(v.right)}</Label>
      <line x1={10} y1={36} x2={VIEW_W - 10} y2={36} stroke={palette.gridLine} />
      {rows.map((r, i) => {
        const shown = reveal(step, i + 1, p);
        const y = 44 + i * rh + rh / 2;
        return (
          <g key={i} opacity={0.12 + 0.88 * shown}>
            <text x={cx[0]} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill={palette.muted}>{r.aspect}</text>
            {[r.left, r.right].map((cell, j) => (
              <g key={j}>
                {wrap(cell, 20).map((ln, li, arr) => (
                  <text key={li} x={cx[j + 1]} y={y + 4 + (li - (arr.length - 1) / 2) * 13} textAnchor="middle" fontSize={12} fill={palette.text}>{ln}</text>
                ))}
              </g>
            ))}
            <line x1={10} y1={44 + (i + 1) * rh} x2={VIEW_W - 10} y2={44 + (i + 1) * rh} stroke={palette.gridLine} strokeOpacity={0.6} />
          </g>
        );
      })}
    </g>
  );
}

export function PartsWalkthrough({ v, step, p, palette }: RendererProps) {
  const parts = (v.parts as unknown as { name: string; job: string }[]) ?? [];
  const k = parts.length;
  const cy = VIEW_H / 2 + 10;
  const all = step > k;
  return (
    <g>
      <Box x={VIEW_W / 2} y={cy} w={110} h={46} text={String(v.whole)} color={SIGNATURE.green} bold textColor={palette.text} />
      {parts.map((pt, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / k;
        const x = VIEW_W / 2 + 150 * Math.cos(a), y = cy + 90 * Math.sin(a);
        const on = all || step === i + 1;
        const seen = reveal(step, i + 1, p);
        return (
          <g key={i}>
            <line x1={VIEW_W / 2 + 55 * Math.cos(a)} y1={cy + 23 * Math.sin(a)} x2={x - 40 * Math.cos(a)} y2={y - 12 * Math.sin(a)}
              stroke={on ? SIGNATURE.orange : palette.gridLine} strokeWidth={on ? 2 : 1} />
            <Box x={x} y={y} w={86} h={30} text={pt.name} color={on ? SIGNATURE.orange : palette.muted}
              opacity={0.3 + 0.7 * Math.max(seen, all ? 1 : 0)} bold={on} textColor={palette.text} />
          </g>
        );
      })}
    </g>
  );
}

export const TEXT_RENDERERS = {
  process_steps: ProcessSteps,
  sort_groups: SortGroups,
  compare_two: CompareTwo,
  parts_walkthrough: PartsWalkthrough,
};
