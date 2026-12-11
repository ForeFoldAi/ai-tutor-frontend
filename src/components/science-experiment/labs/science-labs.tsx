/**
 * Science lab SVG renderers — one polished diagram per ontology visualizationType.
 * biology/chem molecules use CPK colors where noted — not signature palette.
 */
import { cn } from "@/lib/utils";
import { roundForDisplay } from "@/components/math-lesson/formula-utils";
import { SIGNATURE } from "@/components/math-lesson/design-tokens";
import type { ExperimentViewMode } from "@/types/science-experiment";
import { CPK } from "../science-tokens";
import { computeMotion } from "../experiment-utils";

/** N/cm² with the textbook's N/m² (pascal): 50 N on 20000 cm² → "0.0025 N/cm² (25 N/m²)". */
function pressureText(pNcm2: number): string {
  return `${roundForDisplay(pNcm2)} N/cm² (${roundForDisplay(pNcm2 * 10000)} N/m²)`;
}

export interface LabProps {
  experimentType: string;
  view: ExperimentViewMode;
  values: Record<string, number>;
  animating: boolean;
  /** Seconds since Play started (0 when idle) — drives continuous motion. */
  phase?: number;
  colorHint?: string;
  onObservation?: (text: string) => void;
}

function LabSvg({
  children,
  className,
  viewBox = "0 0 360 220",
}: {
  children: React.ReactNode;
  className?: string;
  viewBox?: string;
}) {
  return (
    <svg
      viewBox={viewBox}
      className={cn("mx-auto block h-full max-h-[280px] w-full max-w-full overflow-hidden", className)}
      overflow="hidden"
      role="img"
    >
      <defs>
        <marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="#1a1a1f" />
        </marker>
      </defs>
      {children}
    </svg>
  );
}

function Lbl({
  x,
  y,
  children,
  size = 11,
  anchor = "middle",
  fill = "#1a1a1f",
}: {
  x: number;
  y: number;
  children: React.ReactNode;
  size?: number;
  anchor?: "start" | "middle" | "end";
  fill?: string;
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fill={fill} fontFamily="system-ui, sans-serif">
      {children}
    </text>
  );
}

function Sci({ eq, note }: { eq: string; note?: string }) {
  return (
    <foreignObject x="20" y="30" width="320" height="160">
      <div className="flex flex-col items-center justify-center h-full text-center px-4 space-y-2">
        <p className="text-base font-mono font-semibold" style={{ color: SIGNATURE.blue }}>{eq}</p>
        {note ? <p className="text-xs text-[#6b6c76]">{note}</p> : null}
      </div>
    </foreignObject>
  );
}

function pulse(on: boolean) {
  return on ? "animate-pulse" : "";
}

function bounce(on: boolean) {
  return on ? "animate-bounce" : "";
}

/** 0→1→0 triangle wave: bounce between walls without trig wobble. */
function tri01(t: number): number {
  const x = ((t % 2) + 2) % 2;
  return x < 1 ? x : 2 - x;
}

/** Point at fraction f (0–1) along a polyline. */
function along(points: [number, number][], f: number): [number, number] {
  const segs = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  const total = segs.reduce((a, b) => a + b, 0) || 1;
  let d = (((f % 1) + 1) % 1) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i]) {
      const t = segs[i] ? d / segs[i] : 0;
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t];
    }
    d -= segs[i];
  }
  return points[points.length - 1];
}

/** Light pulses travelling along a ray path while playing. */
function Pulses({ points, phase, color, count = 3, speed = 0.45 }: { points: [number, number][]; phase: number; color: string; count?: number; speed?: number }) {
  if (!phase) return null;
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const [x, y] = along(points, phase * speed + i / count);
        return <circle key={i} cx={x} cy={y} r="4" fill={color} opacity="0.9" />;
      })}
    </>
  );
}

type LabFn = React.FC<LabProps>;

function tri(real: LabFn, micro: LabFn, sci: LabFn): LabFn {
  return (p) => {
    if (p.view === "microscopic") return micro(p);
    if (p.view === "scientific") return sci(p);
    return real(p);
  };
}

// ─── human-body-basics ───────────────────────────────────────────────────────
const HumanBodyBasicsLab = tri(
  ({ animating }) => (
    <LabSvg>
      <circle cx="180" cy="55" r="28" fill="#fcd9b6" stroke="#c4a882" />
      <Lbl x={180} y={60}>Head</Lbl>
      <rect x="165" y="83" width="30" height="45" rx="8" fill="#2d70b3" opacity="0.85" />
      <Lbl x={180} y={108}>Torso</Lbl>
      <line x1="165" y1="95" x2="130" y2="120" stroke="#388c46" strokeWidth="8" strokeLinecap="round" />
      <line x1="195" y1="95" x2="230" y2="120" stroke="#388c46" strokeWidth="8" strokeLinecap="round" />
      <Lbl x={120} y={130}>Arm</Lbl>
      <line x1="175" y1="128" x2="165" y2="175" stroke="#6042a6" strokeWidth="8" strokeLinecap="round" />
      <line x1="185" y1="128" x2="195" y2="175" stroke="#6042a6" strokeWidth="8" strokeLinecap="round" />
      <Lbl x={180} y={195}>Legs</Lbl>
      <circle cx="145" cy="48" r="4" fill="#1a1a1f" className={pulse(animating)} />
      <circle cx="215" cy="48" r="4" fill="#1a1a1f" className={pulse(animating)} />
      <Lbl x={145} y={38} size={9}>Eye</Lbl>
      <Lbl x={215} y={38} size={9}>Eye</Lbl>
    </LabSvg>
  ),
  () => (
    <LabSvg>
      <circle cx="180" cy="110" r="60" fill="#fff5f5" stroke="#c74440" strokeWidth="2" />
      <Lbl x={180} y={115}>Brain (control centre)</Lbl>
      <path d="M120 140 Q180 170 240 140" fill="none" stroke="#388c46" strokeWidth="3" />
      <Lbl x={180} y={185}>Spinal cord</Lbl>
      <circle cx="140" cy="100" r="8" fill="#2d70b3" className="animate-pulse" />
      <Lbl x={140} y={88} size={9}>Nerve</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Sci eq="Senses → Brain → Response" note="Eyes, ears, skin send signals to the brain." /></LabSvg>,
);

// ─── plant-anatomy-lab ───────────────────────────────────────────────────────
const PlantAnatomyLab = tri(
  ({ values, animating }) => {
    const { values: m } = computeMotion("plant-anatomy-lab", values);
    return (
      <LabSvg>
        <rect x="0" y="170" width="360" height="50" fill="#84cc16" opacity="0.5" />
        <Lbl x={40} y={195}>Soil</Lbl>
        <path d="M180 170 L180 120" stroke="#8B4513" strokeWidth="6" />
        <Lbl x={200} y={145}>Stem</Lbl>
        <ellipse cx="180" cy="175" rx="25" ry="8" fill="#a16207" />
        <Lbl x={230} y={178} size={9}>Root</Lbl>
        <ellipse cx="180" cy="90" rx="55" ry="35" fill="#388c46" className={pulse(animating)} />
        <Lbl x={180} y={95}>Leaf</Lbl>
        <circle cx="280" cy="50" r="22" fill="#fde047" className={pulse(animating)} />
        <Lbl x={280} y={55}>Sun</Lbl>
        <Lbl x={180} y={210} size={10}>O₂ rate: {m.oxygen?.toFixed?.(1) ?? "—"}</Lbl>
      </LabSvg>
    );
  },
  ({ values, animating }) => {
    const { values: m } = computeMotion("plant-anatomy-lab", values);
    return (
      <LabSvg>
        <ellipse cx="180" cy="110" rx="90" ry="50" fill="#86efac" opacity="0.4" />
        <Lbl x={180} y={115}>Chloroplast</Lbl>
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={i} cx={100 + i * 40} cy={100 + (i % 2) * 20} r={5 + (m.rate ?? 0) / 20} fill="#388c46" className={bounce(animating)} style={{ animationDelay: `${i * 0.1}s` }} />
        ))}
        <Lbl x={180} y={185}>CO₂ in → O₂ out (rate {m.rate?.toFixed?.(1) ?? "—"})</Lbl>
      </LabSvg>
    );
  },
  () => <LabSvg><Sci eq="6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂" note="Photosynthesis in chloroplasts" /></LabSvg>,
);

// ─── animal-habitat-explorer ─────────────────────────────────────────────────
const AnimalHabitatLab = tri(
  ({ values, animating }) => (
    <LabSvg>
      <rect x="0" y="140" width="120" height="80" fill="#84cc16" />
      <Lbl x={60} y={165}>Forest</Lbl>
      <rect x="120" y="160" width="120" height="60" fill="#0ea5e9" opacity="0.6" />
      <Lbl x={180} y={190}>Water</Lbl>
      <rect x="240" y="150" width="120" height="70" fill="#fde68a" />
      <Lbl x={300} y={185}>Desert</Lbl>
      <circle cx={60 + (values.habitat ?? 1) * 120} cy="120" r="18" fill="#6042a6" className={bounce(animating)} />
      <Lbl x={180} y={115}>Animal adapts to habitat</Lbl>
    </LabSvg>
  ),
  () => (
    <LabSvg>
      <rect x="40" y="60" width="280" height="120" rx="8" fill="#f0fdf4" stroke="#388c46" />
      <Lbl x={180} y={90}>Camouflage / body cover</Lbl>
      <Lbl x={180} y={115}>Feet &amp; limbs for movement</Lbl>
      <Lbl x={180} y={140}>Diet matched to food source</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Sci eq="Adaptation = trait + environment" note="Form fits function in each habitat." /></LabSvg>,
);

// ─── concept-explorer ────────────────────────────────────────────────────────
const ConceptExplorerLab = tri(
  ({ values, animating }) => (
    <LabSvg>
      <rect x="40" y="50" width="100" height="60" rx="8" fill={SIGNATURE.blue} opacity="0.2" stroke={SIGNATURE.blue} />
      <rect x="160" y="50" width="100" height="60" rx="8" fill={SIGNATURE.green} opacity="0.2" stroke={SIGNATURE.green} />
      <rect x="280" y="50" width="60" height="60" rx="8" fill={SIGNATURE.orange} opacity="0.2" stroke={SIGNATURE.orange} className={pulse(animating)} />
      <Lbl x={90} y={85}>Idea A</Lbl>
      <Lbl x={210} y={85}>Idea B</Lbl>
      <Lbl x={310} y={85}>Link</Lbl>
      <path d="M140 80 L160 80 M260 80 L280 80" stroke="#6b6c76" strokeWidth="2" markerEnd="url(#arr)" />
      <Lbl x={180} y={170}>Explore: {values.value1 ?? 5} + {values.value2 ?? 3} = {(values.value1 ?? 5) + (values.value2 ?? 3)}</Lbl>
    </LabSvg>
  ),
  () => (
    <LabSvg>
      <circle cx="180" cy="110" r="70" fill="none" stroke={SIGNATURE.purple} strokeWidth="2" strokeDasharray="6 4" />
      <Lbl x={180} y={115}>Hidden details inside</Lbl>
    </LabSvg>
  ),
  ({ values }) => <LabSvg><Sci eq={`Effect = ${values.value1 ?? 5} × ${values.value2 ?? 3}`} note="Concept relationships" /></LabSvg>,
);

// ─── food-chain-simple ───────────────────────────────────────────────────────
const FoodChainLab = tri(
  ({ animating }) => (
    <LabSvg>
      <circle cx="70" cy="110" r="25" fill="#388c46" className={pulse(animating)} />
      <Lbl x={70} y={115} size={9}>Plant</Lbl>
      <path d="M95 110 H130" stroke="#1a1a1f" strokeWidth="2" markerEnd="url(#arr)" />
      <circle cx="165" cy="110" r="22" fill="#e08a2b" />
      <Lbl x={165} y={115} size={9}>Herbivore</Lbl>
      <path d="M187 110 H222" stroke="#1a1a1f" strokeWidth="2" />
      <circle cx="255" cy="110" r="24" fill="#6042a6" />
      <Lbl x={255} y={115} size={9}>Carnivore</Lbl>
      <Lbl x={180} y={180}>Energy flows one way →</Lbl>
    </LabSvg>
  ),
  () => (
    <LabSvg>
      <Lbl x={180} y={60}>Sunlight → chemical energy in plants</Lbl>
      <rect x="80" y="80" width="200" height="30" fill="#fde047" opacity="0.5" />
      <Lbl x={180} y={100}>Glucose in cells</Lbl>
      <Lbl x={180} y={150}>~10% passed to next level</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Sci eq="Energy: Sun → Producer → Consumer" note="Food chains show who eats whom." /></LabSvg>,
);

// ─── water-cycle-animator ────────────────────────────────────────────────────
const WaterCycleLab = tri(
  ({ values, animating }) => {
    const { values: m } = computeMotion("water-cycle-animator", values);
    return (
      <LabSvg>
        <rect x="0" y="160" width="360" height="60" fill="#2d70b3" opacity="0.35" />
        <Lbl x={50} y={190}>Ocean / Lake</Lbl>
        <circle cx="300" cy="45" r="28" fill="#fde047" className={pulse(animating)} />
        <Lbl x={300} y={50}>Sun</Lbl>
        <ellipse cx="120" cy="70" rx="55" ry="22" fill="#e2e8f0" />
        <Lbl x={120} y={75}>Cloud</Lbl>
        {animating ? (
          <>
            <path d="M120 160 Q120 100 120 70" stroke="#38bdf8" strokeWidth="2" fill="none" className="animate-pulse" />
            <path d="M200 70 Q220 120 200 160" stroke="#38bdf8" strokeWidth="2" fill="none" strokeDasharray="4 4" className="animate-pulse" />
          </>
        ) : null}
        <Lbl x={180} y={210} size={10}>Evap: {m.evaporation?.toFixed?.(1) ?? "—"}</Lbl>
      </LabSvg>
    );
  },
  () => (
    <LabSvg>
      {[...Array(12)].map((_, i) => (
        <circle key={i} cx={60 + (i % 4) * 70} cy={70 + Math.floor(i / 4) * 40} r="4" fill="#2d70b3" className="animate-bounce" style={{ animationDelay: `${i * 0.05}s` }} />
      ))}
      <Lbl x={180} y={180}>H₂O molecules evaporate from surface</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Sci eq="Evaporation → Condensation → Precipitation" note="Solar energy drives the cycle." /></LabSvg>,
);

// ─── human-body-system-3d ────────────────────────────────────────────────────
const HumanBodySystemLab = tri(
  ({ animating }) => (
    <LabSvg>
      <ellipse cx="180" cy="100" rx="50" ry="70" fill="#fcd9b6" stroke="#c4a882" />
      <path d="M155 90 Q180 120 205 90" fill="#c74440" opacity="0.7" className={pulse(animating)} />
      <Lbl x={180} y={105}>Heart</Lbl>
      <path d="M160 130 L200 130 L190 160 L170 160 Z" fill="#388c46" opacity="0.5" />
      <Lbl x={180} y={148}>Lungs</Lbl>
      <Lbl x={180} y={195}>Organ systems work together</Lbl>
    </LabSvg>
  ),
  ({ values }) => {
    const hr = values.heart_rate ?? 72;
    return (
      <LabSvg>
        <circle cx="180" cy="110" r="45" fill="#fee2e2" stroke="#c74440" strokeWidth="2" className="animate-pulse" />
        <Lbl x={180} y={115}>Heart chambers</Lbl>
        <Lbl x={180} y={180}>{hr} bpm — blood carries O₂ &amp; nutrients</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => <LabSvg><Sci eq={`Heart rate ≈ ${values.heart_rate ?? 72} bpm`} note="Circulatory + respiratory systems linked." /></LabSvg>,
);

// ─── life-cycle-animator ─────────────────────────────────────────────────────
const LifeCycleLab = tri(
  ({ values, animating }) => {
    const stage = Math.floor((values.stage ?? 1) % 4);
    const labels = ["Egg", "Larva", "Pupa", "Adult"];
    return (
      <LabSvg>
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <circle cx={70 + i * 80} cy="110" r="28" fill={i === stage ? SIGNATURE.orange : "#e8e8ec"} stroke={SIGNATURE.green} className={i === stage && animating ? "animate-pulse" : ""} />
            <Lbl x={70 + i * 80} y={115} size={9}>{labels[i]}</Lbl>
          </g>
        ))}
        <path d="M98 110 H122 M178 110 H202 M258 110 H282" stroke="#6b6c76" strokeWidth="2" />
      </LabSvg>
    );
  },
  () => (
    <LabSvg>
      <Lbl x={180} y={80}>Cells divide &amp; specialise</Lbl>
      <circle cx="180" cy="120" r="40" fill="#dcfce7" stroke="#388c46" />
      <Lbl x={180} y={125}>Growth inside</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Sci eq="Life cycle: birth → growth → reproduction" note="Metamorphosis in insects &amp; amphibians." /></LabSvg>,
);

// ─── weather-climate-simulator ───────────────────────────────────────────────
const WeatherClimateLab = tri(
  ({ values, animating }) => (
    <LabSvg>
      <rect x="0" y="150" width="360" height="70" fill="#84cc16" opacity="0.4" />
      <circle cx="80" cy="60" r="30" fill="#fde047" className={pulse(animating)} />
      <Lbl x={80} y={65}>Sun</Lbl>
      <ellipse cx="220" cy="70" rx="70" ry="28" fill="#94a3b8" opacity="0.7" />
      <Lbl x={220} y={75}>Cloud</Lbl>
      <Lbl x={180} y={130}>Temp: {values.temperature ?? 25}°C | Humidity: {values.humidity ?? 60}%</Lbl>
      <path d="M300 100 L340 80 L320 120 Z" fill="#2d70b3" className={animating ? "animate-bounce" : ""} />
      <Lbl x={330} y={140} size={9}>Wind</Lbl>
    </LabSvg>
  ),
  () => (
    <LabSvg>
      <Lbl x={180} y={90}>Warm air rises → low pressure</Lbl>
      <Lbl x={180} y={120}>Cool air sinks → high pressure</Lbl>
      <path d="M100 140 Q180 100 260 140" fill="none" stroke="#2d70b3" strokeWidth="2" />
      <Lbl x={180} y={170}>Convection cells</Lbl>
    </LabSvg>
  ),
  ({ values }) => <LabSvg><Sci eq={`Dew point ∝ humidity (${values.humidity ?? 60}%)`} note="Weather = short-term; climate = long-term pattern." /></LabSvg>,
);

// ─── simple-machines-lab ─────────────────────────────────────────────────────
const SimpleMachinesLab = tri(
  ({ values, animating }) => {
    const load = values.load ?? 10;
    const effort = values.effort ?? 4;
    const ma = load / Math.max(1, effort);
    return (
      <LabSvg>
        <polygon points="80,160 280,160 180,140" fill="#94a3b8" />
        <Lbl x={180} y={175}>Fulcrum</Lbl>
        <rect x="100" y="110" width="160" height="12" fill="#6042a6" transform={`rotate(${-5 + effort} 180 116)`} className={animating ? "transition-transform" : ""} />
        <rect x="110" y="85" width="40" height="30" fill="#2d70b3" />
        <Lbl x={130} y={105} size={9}>Load</Lbl>
        <Lbl x={250} y={100}>Effort</Lbl>
        <Lbl x={180} y={210} size={10}>MA ≈ {ma.toFixed(1)}</Lbl>
      </LabSvg>
    );
  },
  () => <LabSvg><Lbl x={180} y={110}>Lever: force × distance trade-off</Lbl></LabSvg>,
  ({ values }) => <LabSvg><Sci eq={`MA = Load / Effort = ${((values.load ?? 10) / Math.max(1, values.effort ?? 4)).toFixed(1)}`} note="Wheel, pulley, inclined plane save effort." /></LabSvg>,
);

// ─── states-of-matter-lab ────────────────────────────────────────────────────
// Particles in a box: a solid vibrates on a lattice, a liquid slides around at the bottom,
// a gas flies and bounces off every wall — speed rises with temperature.
function particleState(temp: number): "Solid" | "Liquid" | "Gas" {
  return temp < 0 ? "Solid" : temp < 100 ? "Liquid" : "Gas";
}

function ParticleBox({ temp, phase }: { temp: number; phase: number }) {
  const state = particleState(temp);
  const speed = Math.max(0.15, (temp + 20) / 40);
  const box = { x: 100, y: 34, w: 160, h: 150 };
  const n = 16;
  const pts = Array.from({ length: n }, (_, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const seed = (i * 37) % 11;
    if (state === "Solid") {
      const jig = 1.2 + speed * 1.2;
      return [
        box.x + 35 + col * 30 + jig * Math.sin(phase * 18 + i),
        box.y + box.h - 22 - row * 26 + jig * Math.cos(phase * 21 + i * 1.3),
      ];
    }
    if (state === "Liquid") {
      const x = box.x + 14 + tri01(phase * speed * 0.35 + seed / 11 + col * 0.21) * (box.w - 28);
      const y = box.y + box.h - 14 - (row * 15 + 3 * Math.sin(phase * 3 * speed + i));
      return [x, y];
    }
    return [
      box.x + 8 + tri01(phase * speed * 0.55 + seed / 7) * (box.w - 16),
      box.y + 8 + tri01(phase * speed * 0.43 + (i * 13) / 17) * (box.h - 16),
    ];
  });
  return (
    <>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="8" fill="#fff" stroke={SIGNATURE.blue} strokeWidth="2" />
      {state === "Liquid" ? (
        <rect x={box.x + 2} y={box.y + box.h - 72} width={box.w - 4} height="70" rx="6" fill="#dbeafe" opacity="0.6" />
      ) : null}
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={state === "Gas" ? 6 : 9} fill={SIGNATURE.blue} stroke="#1e3a8a" strokeWidth="0.8" />
      ))}
      <Lbl x={180} y={24} size={12}>{state}</Lbl>
      <Lbl x={180} y={206} size={10} fill="#475569">{temp.toFixed(0)}°C — {state === "Solid" ? "vibrate in place" : state === "Liquid" ? "slide past each other" : "fly freely and fill the box"}</Lbl>
    </>
  );
}

const StatesOfMatterLab = tri(
  ({ values, phase = 0 }) => (
    <LabSvg>
      <ParticleBox temp={values.temperature ?? 20} phase={phase || 0.001} />
    </LabSvg>
  ),
  ({ values, phase = 0 }) => {
    const temp = values.temperature ?? 20;
    const speed = Math.max(0.15, (temp + 20) / 40);
    return (
      <LabSvg>
        {[0, 1, 2].map((k) => {
          const [x, y] = [100 + k * 80, 110];
          const a = (phase * speed * 2 + k) * Math.PI;
          return (
            <g key={k}>
              <circle cx={x + 14 * Math.cos(a)} cy={y + 14 * Math.sin(a)} r="9" fill={SIGNATURE.blue} />
              <line x1={x} y1={y} x2={x + 26 * Math.cos(a)} y2={y + 26 * Math.sin(a)} stroke={SIGNATURE.orange} strokeWidth="2" markerEnd="url(#arr)" />
            </g>
          );
        })}
        <Lbl x={180} y={190} size={11}>More heat → more kinetic energy → faster particles</Lbl>
      </LabSvg>
    );
  },
  () => <LabSvg><Sci eq="Solid ⇌ Liquid ⇌ Gas" note="Heating gives particles energy to overcome the forces holding them together." /></LabSvg>,
);

// ─── ecosystem-lab ─────────────────────────────────────────────────────────────
const EcosystemLab = tri(
  ({ values, animating }) => (
    <LabSvg>
      <rect x="20" y="40" width="320" height="140" rx="12" fill="#dcfce7" stroke="#388c46" />
      <circle cx="80" cy="100" r="20" fill="#388c46" className={pulse(animating)} />
      <Lbl x={80} y={105} size={9}>Producer</Lbl>
      <circle cx="180" cy="90" r="18" fill="#e08a2b" />
      <Lbl x={180} y={95} size={9}>Consumer</Lbl>
      <circle cx="280" cy="110" r="16" fill="#6042a6" />
      <Lbl x={280} y={115} size={9}>Decomposer</Lbl>
      <Lbl x={180} y={170}>Biodiversity: {values.biodiversity ?? 50}%</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Nutrients cycle; energy flows one way</Lbl></LabSvg>,
  () => <LabSvg><Sci eq="Producers + Consumers + Decomposers" note="Balance keeps ecosystems healthy." /></LabSvg>,
);

// ─── material-sorting-lab ────────────────────────────────────────────────────
const MaterialSortingLab = tri(
  ({ values }) => (
    <LabSvg>
      <rect x="40" y="50" width="80" height="100" fill="#fef3c7" stroke="#e08a2b" />
      <Lbl x={80} y={105}>Magnetic</Lbl>
      <rect x="140" y="50" width="80" height="100" fill="#dbeafe" stroke="#2d70b3" />
      <Lbl x={180} y={105}>Non-magnetic</Lbl>
      <rect x="240" y="50" width="80" height="100" fill="#f3e8ff" stroke="#6042a6" />
      <Lbl x={280} y={105}>Insulator</Lbl>
      <Lbl x={180} y={190}>Sorted: {Math.round(values.sorted ?? 60)}%</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Properties: lustre, hardness, conductivity</Lbl></LabSvg>,
  () => <LabSvg><Sci eq="Group by observable properties" note="Classification before naming." /></LabSvg>,
);

// ─── separation-techniques-lab ───────────────────────────────────────────────
const SeparationLab = tri(
  ({ values, animating }) => (
    <LabSvg>
      <path d="M150 50 L170 50 L180 130 L140 130 Z" fill="#e2e8f0" stroke="#94a3b8" />
      <Lbl x={160} y={145}>Filter funnel</Lbl>
      <circle cx="160" cy="100" r="8" fill="#6042a6" className={animating ? "animate-bounce" : ""} />
      <rect x="130" y="155" width="60" height="40" fill="#2d70b3" opacity="0.3" />
      <Lbl x={160} y={178}>Filtrate</Lbl>
      <Lbl x={280} y={100}>Purity: {Math.round(values.purity ?? 75)}%</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Particle size decides method</Lbl></LabSvg>,
  () => <LabSvg><Sci eq="Filtration | Evaporation | Decantation" note="Separate mixtures by physical means." /></LabSvg>,
);

// ─── reaction-simulator ──────────────────────────────────────────────────────
const ReactionSimulatorLab = tri(
  ({ values, animating }) => {
    const { values: m } = computeMotion("reaction-simulator", values);
    return (
      <LabSvg>
        <rect x="120" y="55" width="40" height="6" fill="#94a3b8" transform="rotate(-10 140 58)" />
        {animating ? (
          <>
            <ellipse cx="180" cy="45" rx="35" ry="20" fill="#fde047" opacity="0.8" className="animate-pulse" />
            <ellipse cx="180" cy="40" rx="20" ry="12" fill="#fff" />
          </>
        ) : null}
        <Lbl x={180} y={150}>Mg + O₂ → bright flame</Lbl>
        <Lbl x={180} y={175} size={10}>Rate: {m.reaction_rate?.toFixed?.(2) ?? "—"}</Lbl>
      </LabSvg>
    );
  },
  () => (
    <LabSvg>
      <circle cx="120" cy="100" r="14" fill="#909090" /><Lbl x={120} y={130} size={9}>Mg</Lbl>
      <circle cx="180" cy="100" r="12" fill="#ff0d0d" /><Lbl x={180} y={130} size={9}>O</Lbl>
      <path d="M200 100 H240" stroke="#e08a2b" strokeWidth="2" />
      <circle cx="280" cy="100" r="16" fill="#cbd5e1" /><Lbl x={280} y={130} size={9}>MgO</Lbl>
    </LabSvg>
  ),
  ({ values }) => {
    const { values: m } = computeMotion("reaction-simulator", values);
    return <LabSvg><Sci eq="2Mg + O₂ → 2MgO" note={`Rate ∝ T × conc → ${m.reaction_rate?.toFixed?.(2) ?? "—"}`} /></LabSvg>;
  },
);

// ─── motion-grapher ────────────────────────────────────────────────────────────
const MotionGrapherLab = tri(
  ({ values, animating }) => {
    const d = values.distance ?? 50;
    return (
      <LabSvg>
        <line x1="40" y1="170" x2="320" y2="170" stroke="#1a1a1f" strokeWidth="2" />
        <rect x={40 + d * 2.5} y="140" width="30" height="30" fill={SIGNATURE.blue} className={animating ? "animate-bounce" : ""} />
        <Lbl x={55 + d * 2.5} y={135}>Object</Lbl>
        <polyline points="40,50 120,90 200,70 320,110" fill="none" stroke={SIGNATURE.red} strokeWidth="2" />
        <Lbl x={180} y={40}>Distance–time graph</Lbl>
      </LabSvg>
    );
  },
  () => <LabSvg><Lbl x={180} y={110}>Position changes each instant</Lbl></LabSvg>,
  ({ values }) => {
    const { values: m } = computeMotion("motion-grapher", values);
    return <LabSvg><Sci eq={`v = Δs/Δt ≈ ${m.velocity?.toFixed?.(2) ?? "—"} m/s`} note={`a = ${m.acceleration?.toFixed?.(2) ?? "—"} m/s²`} /></LabSvg>;
  },
);

// ─── light-optics-bench ────────────────────────────────────────────────────────
// Three setups, drawn to scale from the slider values:
//   0 plane mirror (angle i = angle r), 1 glass block (Snell, n = 1.5), 2 convex lens (lens formula).
const RAY = SIGNATURE.orange;
const RAY_OUT = SIGNATURE.blue;
const AXIS = "#94a3b8";
const GLASS_N = 1.5;
const LENS_X = 180;
const AXIS_Y = 112;
const PX_PER_CM = 2.6;

function opticsSetup(values: Record<string, number>): 0 | 1 | 2 {
  const s = Math.round(values.setup ?? values.mode ?? 0);
  return s === 2 ? 2 : s === 1 ? 1 : 0;
}

/** Point at distance `len` from (x, y) along `deg` (0 = +x, 90 = up on screen). */
function polar(x: number, y: number, len: number, deg: number): [number, number] {
  const r = (deg * Math.PI) / 180;
  return [x + len * Math.cos(r), y - len * Math.sin(r)];
}

function AngleArc({ cx, cy, r, from, to, color }: { cx: number; cy: number; r: number; from: number; to: number; color: string }) {
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, to);
  const sweep = to > from ? 0 : 1;
  return <path d={`M${x1},${y1} A${r},${r} 0 0 ${sweep} ${x2},${y2}`} fill="none" stroke={color} strokeWidth="1.5" />;
}

/** Extend the line through a→b to the canvas edge (x = 6 or 354). */
function extend(a: [number, number], b: [number, number], toX: number): [number, number] {
  const dx = b[0] - a[0];
  if (Math.abs(dx) < 1e-6) return b;
  const t = (toX - a[0]) / dx;
  return [toX, a[1] + t * (b[1] - a[1])];
}

function MirrorScene({ angle, animating, phase = 0 }: { angle: number; animating: boolean; phase?: number }) {
  const P: [number, number] = [236, AXIS_Y];
  const a = polar(P[0], P[1], 118, 180 - angle); // incident comes from upper left
  const b = polar(P[0], P[1], 118, 180 + angle); // reflected leaves to lower left
  return (
    <>
      <rect x="236" y="26" width="10" height="172" fill="#e2e8f0" />
      <line x1="236" y1="26" x2="236" y2="198" stroke="#64748b" strokeWidth="3" />
      <Lbl x={252} y={40} anchor="start" size={10} fill="#475569">Mirror</Lbl>
      <line x1="120" y1={AXIS_Y} x2="236" y2={AXIS_Y} stroke={AXIS} strokeDasharray="5 4" />
      <Lbl x={118} y={AXIS_Y + 4} anchor="end" size={9} fill="#64748b">normal</Lbl>
      <line x1={a[0]} y1={a[1]} x2={P[0]} y2={P[1]} stroke={RAY} strokeWidth="2.5" markerEnd="url(#arr)" className={pulse(animating)} />
      <line x1={P[0]} y1={P[1]} x2={b[0]} y2={b[1]} stroke={RAY_OUT} strokeWidth="2.5" markerEnd="url(#arr)" />
      <AngleArc cx={P[0]} cy={P[1]} r={30} from={180 - angle} to={180} color={RAY} />
      <AngleArc cx={P[0]} cy={P[1]} r={30} from={180} to={180 + angle} color={RAY_OUT} />
      <Lbl x={a[0] + 4} y={a[1] - 6} anchor="start" size={10} fill={RAY}>incident ray</Lbl>
      <Lbl x={b[0] + 4} y={b[1] + 14} anchor="start" size={10} fill={RAY_OUT}>reflected ray</Lbl>
      <Lbl x={196} y={AXIS_Y - 10} size={10} fill={RAY}>i = {angle}°</Lbl>
      <Lbl x={196} y={AXIS_Y + 20} size={10} fill={RAY_OUT}>r = {angle}°</Lbl>
      <Pulses points={[a, P, b]} phase={phase} color={RAY} />
    </>
  );
}

function GlassScene({ angle, refracted, animating, phase = 0 }: { angle: number; refracted: number; animating: boolean; phase?: number }) {
  const P: [number, number] = [180, 92];
  const a = polar(P[0], P[1], 92, 90 + angle);
  const b = polar(P[0], P[1], 120, 270 + refracted);
  const weak = polar(P[0], P[1], 70, 90 - angle);
  return (
    <>
      <rect x="30" y="92" width="300" height="110" fill="#dbeafe" opacity="0.7" />
      <line x1="30" y1="92" x2="330" y2="92" stroke="#60a5fa" strokeWidth="2" />
      <Lbl x={40} y={84} anchor="start" size={10} fill="#64748b">Air</Lbl>
      <Lbl x={40} y={110} anchor="start" size={10} fill="#1d4ed8">Glass (n = 1.5)</Lbl>
      <line x1="180" y1="16" x2="180" y2="204" stroke={AXIS} strokeDasharray="5 4" />
      <Lbl x={184} y={22} anchor="start" size={9} fill="#64748b">normal</Lbl>
      <line x1={a[0]} y1={a[1]} x2={P[0]} y2={P[1]} stroke={RAY} strokeWidth="2.5" markerEnd="url(#arr)" className={pulse(animating)} />
      <line x1={P[0]} y1={P[1]} x2={b[0]} y2={b[1]} stroke={RAY_OUT} strokeWidth="2.5" markerEnd="url(#arr)" />
      <line x1={P[0]} y1={P[1]} x2={weak[0]} y2={weak[1]} stroke={RAY} strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
      <AngleArc cx={P[0]} cy={P[1]} r={28} from={90 + angle} to={90} color={RAY} />
      <AngleArc cx={P[0]} cy={P[1]} r={36} from={270} to={270 + refracted} color={RAY_OUT} />
      <Lbl x={166} y={58} anchor="end" size={10} fill={RAY}>i = {angle}°</Lbl>
      <Lbl x={194} y={144} anchor="start" size={10} fill={RAY_OUT}>r = {refracted.toFixed(1)}°</Lbl>
      <Lbl x={300} y={190} anchor="end" size={10} fill="#1d4ed8">bends toward the normal</Lbl>
      {/* slower in glass: same time, shorter steps */}
      {phase ? [0, 1, 2].map((i) => {
        const f = (phase * 0.45 + i / 3) % 1;
        const inAir = f < 0.45;
        const [x, y] = inAir ? along([a, P], f / 0.45) : along([P, b], ((f - 0.45) / 0.55) * 0.75);
        return <circle key={i} cx={x} cy={y} r="4" fill={inAir ? RAY : RAY_OUT} />;
      }) : null}
    </>
  );
}

function LensScene({ u, f, animating, phase = 0 }: { u: number; f: number; animating: boolean; phase?: number }) {
  const k = PX_PER_CM;
  const h0 = 34;
  const ox = LENS_X - u * k;
  const tip: [number, number] = [ox, AXIS_Y - h0];
  const atInfinity = Math.abs(u - f) < 0.25;
  const v = atInfinity ? Infinity : (u * f) / (u - f); // real-is-positive form of 1/f = 1/v - 1/u
  const m = atInfinity ? Infinity : -v / u;
  const ix = LENS_X + v * k;
  const iy = AXIS_Y - m * h0; // screen y grows downward: m < 0 (inverted) lands below the axis
  const virtual = Number.isFinite(v) && v < 0;
  const onCanvas = Number.isFinite(ix) && ix > 8 && ix < 352 && Math.abs(iy - AXIS_Y) < 104;
  const F2: [number, number] = [LENS_X + f * k, AXIS_Y];
  const lensTop: [number, number] = [LENS_X, AXIS_Y - h0];
  const ray1End = extend(lensTop, F2, 354);
  const center: [number, number] = [LENS_X, AXIS_Y];
  const ray2End = extend(tip, center, 354);
  return (
    <>
      <line x1="6" y1={AXIS_Y} x2="354" y2={AXIS_Y} stroke={AXIS} strokeWidth="1" />
      <ellipse cx={LENS_X} cy={AXIS_Y} rx="9" ry="82" fill="#dbeafe" stroke="#60a5fa" strokeWidth="1.5" opacity="0.85" />
      {[-2, -1, 1, 2].map((n) => {
        const x = LENS_X + n * f * k;
        if (x < 6 || x > 354) return null;
        return (
          <g key={n}>
            <circle cx={x} cy={AXIS_Y} r="2.5" fill="#475569" />
            <Lbl x={x} y={AXIS_Y + 14} size={9} fill="#475569">{Math.abs(n) === 2 ? "2F" : "F"}</Lbl>
          </g>
        );
      })}
      <line x1={ox} y1={AXIS_Y} x2={tip[0]} y2={tip[1]} stroke={SIGNATURE.green} strokeWidth="3" markerEnd="url(#arr)" />
      <Lbl x={ox} y={AXIS_Y + 26} size={10} fill={SIGNATURE.green}>object</Lbl>
      {/* Ray 1: parallel to the axis, then through the far focus. Ray 2: straight through the centre. */}
      <line x1={tip[0]} y1={tip[1]} x2={lensTop[0]} y2={lensTop[1]} stroke={RAY} strokeWidth="2" className={pulse(animating)} />
      <line x1={lensTop[0]} y1={lensTop[1]} x2={ray1End[0]} y2={ray1End[1]} stroke={RAY} strokeWidth="2" />
      <line x1={tip[0]} y1={tip[1]} x2={ray2End[0]} y2={ray2End[1]} stroke={RAY} strokeWidth="2" opacity="0.85" />
      <Pulses points={[tip, lensTop, ray1End]} phase={phase} color={RAY} count={2} speed={0.4} />
      <Pulses points={[tip, ray2End]} phase={phase} color={RAY} count={2} speed={0.4} />
      {virtual && onCanvas ? (
        <>
          <line x1={lensTop[0]} y1={lensTop[1]} x2={ix} y2={iy} stroke={RAY} strokeWidth="1.2" strokeDasharray="4 3" opacity="0.7" />
          <line x1={tip[0]} y1={tip[1]} x2={ix} y2={iy} stroke={RAY} strokeWidth="1.2" strokeDasharray="4 3" opacity="0.7" />
        </>
      ) : null}
      {onCanvas ? (
        <>
          <line
            x1={ix}
            y1={AXIS_Y}
            x2={ix}
            y2={iy}
            stroke={RAY_OUT}
            strokeWidth="3"
            strokeDasharray={virtual ? "5 3" : undefined}
            markerEnd="url(#arr)"
          />
          <Lbl x={ix} y={iy < AXIS_Y ? iy - 6 : iy + 14} size={10} fill={RAY_OUT}>image</Lbl>
        </>
      ) : (
        <Lbl x={300} y={30} anchor="end" size={10} fill={RAY_OUT}>
          {atInfinity ? "Rays leave parallel — no image" : "Image forms far off to the right"}
        </Lbl>
      )}
    </>
  );
}

export function lensImage(u: number, f: number) {
  if (Math.abs(u - f) < 0.25) return { v: Infinity, m: Infinity, nature: "no image (rays leave parallel)" };
  const v = (u * f) / (u - f);
  const m = -v / u;
  const kind = v > 0 ? "real" : "virtual";
  const way = m < 0 ? "inverted" : "upright";
  const size = Math.abs(Math.abs(m) - 1) < 0.05 ? "same size" : Math.abs(m) > 1 ? "magnified" : "smaller";
  return { v, m, nature: `${kind}, ${way}, ${size}` };
}

const LightOpticsLab = tri(
  ({ values, animating, phase = 0 }) => {
    const setup = opticsSetup(values);
    const { values: m } = computeMotion("light-optics-bench", values);
    const angle = Math.round(m.incident ?? 40);
    const refr = (Math.asin(Math.sin((angle * Math.PI) / 180) / GLASS_N) * 180) / Math.PI;
    return (
      <LabSvg viewBox="0 0 360 220">
        {setup === 0 ? <MirrorScene angle={angle} animating={animating} phase={phase} /> : null}
        {setup === 1 ? <GlassScene angle={angle} refracted={refr} animating={animating} phase={phase} /> : null}
        {setup === 2 ? (
          <LensScene u={values.object_distance ?? 30} f={values.focal_length ?? 10} animating={animating} phase={phase} />
        ) : null}
      </LabSvg>
    );
  },
  ({ values }) => {
    const setup = opticsSetup(values);
    // Wavefronts: same spacing in air, closer together where light slows down (glass / lens).
    return (
      <LabSvg>
        {setup !== 0 ? <rect x="180" y="20" width="160" height="180" fill="#dbeafe" opacity="0.7" /> : null}
        {[...Array(6)].map((_, i) => (
          <line key={`a${i}`} x1={30 + i * 25} y1="40" x2={30 + i * 25} y2="180" stroke={RAY} strokeWidth="2" opacity="0.8" />
        ))}
        {[...Array(setup === 0 ? 0 : 9)].map((_, i) => (
          <line key={`g${i}`} x1={190 + i * 17} y1="40" x2={190 + i * 17} y2="180" stroke={RAY_OUT} strokeWidth="2" opacity="0.8" />
        ))}
        {setup === 0 ? (
          <>
            <line x1="180" y1="30" x2="180" y2="190" stroke="#64748b" strokeWidth="3" />
            <Lbl x={260} y={110} size={11} fill="#475569">Light bounces back at the same speed</Lbl>
          </>
        ) : (
          <>
            <Lbl x={95} y={200} size={10} fill={RAY}>air: fast, wide spacing</Lbl>
            <Lbl x={265} y={200} size={10} fill={RAY_OUT}>glass: slower, waves bunch up</Lbl>
          </>
        )}
      </LabSvg>
    );
  },
  ({ values }) => {
    const setup = opticsSetup(values);
    const { values: m } = computeMotion("light-optics-bench", values);
    if (setup === 0) {
      return <LabSvg><Sci eq={`∠i = ∠r = ${m.incident ?? 40}°`} note="Angle of incidence equals angle of reflection, both measured from the normal." /></LabSvg>;
    }
    if (setup === 1) {
      return <LabSvg><Sci eq={`sin i ÷ sin r = n = ${GLASS_N}`} note={`i = ${m.incident ?? 40}° gives r = ${(m.refracted ?? 25).toFixed(1)}° — light bends toward the normal in glass.`} /></LabSvg>;
    }
    const u = values.object_distance ?? 30;
    const f = values.focal_length ?? 10;
    const img = lensImage(u, f);
    const vTxt = Number.isFinite(img.v) ? `${img.v > 0 ? "+" : ""}${img.v.toFixed(1)} cm` : "∞";
    return (
      <LabSvg>
        <Sci eq="1/v − 1/u = 1/f" note={`u = −${u} cm, f = +${f} cm → v = ${vTxt}. Image: ${img.nature}.`} />
      </LabSvg>
    );
  },
);

// ─── circuit-builder ───────────────────────────────────────────────────────────
// A real loop: cell → switch → bulb → back. Charges flow only when the switch is closed,
// at a speed set by the current; the bulb's glow follows the current too.
const LOOP: [number, number][] = [[70, 150], [70, 60], [290, 60], [290, 150], [70, 150]];

const CircuitBuilderLab = tri(
  ({ values, phase = 0 }) => {
    const on = Math.round(values.switch ?? 1) === 1;
    const v = values.voltage ?? 6;
    const r = Math.max(1, values.resistance ?? 6);
    const current = on ? v / r : 0;
    const glow = Math.min(1, current / 2);
    return (
      <LabSvg>
        <polyline points={LOOP.map((p) => p.join(",")).join(" ")} fill="none" stroke="#64748b" strokeWidth="3" />
        {/* cell */}
        <rect x="58" y="92" width="24" height="34" fill="#fff" stroke="none" />
        <line x1="60" y1="100" x2="80" y2="100" stroke="#1e293b" strokeWidth="3" />
        <line x1="64" y1="112" x2="76" y2="112" stroke="#1e293b" strokeWidth="3" />
        <Lbl x={44} y={110} size={10} anchor="end">{v} V</Lbl>
        {/* switch on the bottom wire */}
        <rect x="160" y="143" width="40" height="14" fill="#fff" />
        <circle cx="162" cy="150" r="3" fill="#1e293b" />
        <circle cx="198" cy="150" r="3" fill="#1e293b" />
        <line x1="162" y1="150" x2={on ? 198 : 192} y2={on ? 150 : 132} stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
        <Lbl x={180} y={176} size={10}>{on ? "switch closed" : "switch open — circuit broken"}</Lbl>
        {/* bulb */}
        <circle cx="180" cy="60" r={18 + glow * 14} fill="#fde047" opacity={glow * 0.45} />
        <circle cx="180" cy="60" r="14" fill={glow > 0 ? `rgba(253, 224, 71, ${0.35 + glow * 0.65})` : "#f1f5f9"} stroke="#a16207" strokeWidth="1.5" />
        <Lbl x={180} y={30} size={10}>bulb ({r} Ω)</Lbl>
        {/* charges */}
        {on && phase
          ? Array.from({ length: 14 }, (_, i) => {
              const [x, y] = along(LOOP, i / 14 + phase * current * 0.12);
              return <circle key={i} cx={x} cy={y} r="3.5" fill={SIGNATURE.orange} />;
            })
          : null}
        <Lbl x={180} y={206} size={11} fill={SIGNATURE.blue}>I = V ÷ R = {current.toFixed(2)} A</Lbl>
      </LabSvg>
    );
  },
  ({ values, phase = 0 }) => {
    const on = Math.round(values.switch ?? 1) === 1;
    const current = on ? (values.voltage ?? 6) / Math.max(1, values.resistance ?? 6) : 0;
    return (
      <LabSvg>
        <rect x="40" y="90" width="280" height="40" rx="20" fill="#e2e8f0" />
        {Array.from({ length: 16 }, (_, i) => {
          const x = 50 + ((((i / 16 + phase * current * 0.15) % 1) + 1) % 1) * 260;
          return <circle key={i} cx={x} cy={110 + ((i % 3) - 1) * 9} r="4" fill={SIGNATURE.orange} />;
        })}
        <Lbl x={180} y={160} size={11}>{on ? "Electrons drift along the wire — more current, faster flow" : "No closed path, so the charges stay put"}</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const { values: m } = computeMotion("circuit-builder", values);
    return <LabSvg><Sci eq="V = I × R" note={`Power P = V × I = ${m.power?.toFixed?.(2) ?? "—"} W`} /></LabSvg>;
  },
);

// ─── magnet-field-visualizer ───────────────────────────────────────────────────
// Compass needles around a bar magnet point along the field (from N round to S); they
// fade with distance and strength. While playing, field "flow" dots run N → S.
function dipoleAt(x: number, y: number): [number, number] {
  const N: [number, number] = [140, 110];
  const S: [number, number] = [220, 110];
  const fx = (p: [number, number], sgn: number) => {
    const dx = x - p[0];
    const dy = y - p[1];
    const r3 = Math.max(60, Math.hypot(dx, dy)) ** 3;
    return [(sgn * dx) / r3, (sgn * dy) / r3];
  };
  const a = fx(N, 1);
  const b = fx(S, -1);
  return [a[0] + b[0], a[1] + b[1]];
}

const MagnetFieldLab = tri(
  ({ values, phase = 0 }) => {
    const strength = (values.strength ?? 70) / 100;
    const dist = values.distance ?? 3;
    const reach = strength * (4 / Math.max(1, dist));
    const needles: [number, number][] = [];
    for (let gx = 40; gx <= 320; gx += 40) for (let gy = 30; gy <= 190; gy += 40) {
      if (gx > 120 && gx < 240 && gy > 90 && gy < 130) continue;
      needles.push([gx, gy]);
    }
    const flow: [number, number][][] = [-1, 1].flatMap((side) =>
      [28, 52].map((h) => [[140, 110], [150, 110 - side * h], [210, 110 - side * h], [220, 110]] as [number, number][]),
    );
    return (
      <LabSvg>
        {flow.map((path, k) => (
          <g key={k}>
            <path d={`M${path[0]} C${path[1]} ${path[2]} ${path[3]}`} fill="none" stroke="#c4b5fd" strokeWidth="1.2" strokeDasharray="3 4" />
            {phase ? <circle r="3" fill="#7c3aed"><animateMotion dur="2.4s" repeatCount="indefinite" path={`M${path[0]} C${path[1]} ${path[2]} ${path[3]}`} /></circle> : null}
          </g>
        ))}
        <rect x="140" y="95" width="40" height="30" fill={SIGNATURE.red} rx="3" />
        <rect x="180" y="95" width="40" height="30" fill={SIGNATURE.blue} rx="3" />
        <Lbl x={160} y={115} fill="#fff" size={12}>N</Lbl>
        <Lbl x={200} y={115} fill="#fff" size={12}>S</Lbl>
        {needles.map(([x, y], i) => {
          const [bx, by] = dipoleAt(x, y);
          const ang = Math.atan2(by, bx);
          const near = Math.hypot(x - 180, y - 110);
          const k = Math.max(0.12, Math.min(1, (reach * 90) / near));
          const wobble = phase ? Math.sin(phase * 6 + i) * 0.08 * (1 - k) : 0;
          const dx = Math.cos(ang + wobble) * 9;
          const dy = Math.sin(ang + wobble) * 9;
          return (
            <g key={i} opacity={k}>
              <line x1={x - dx} y1={y - dy} x2={x} y2={y} stroke={SIGNATURE.blue} strokeWidth="3" strokeLinecap="round" />
              <line x1={x} y1={y} x2={x + dx} y2={y + dy} stroke={SIGNATURE.red} strokeWidth="3" strokeLinecap="round" />
            </g>
          );
        })}
        <Lbl x={180} y={212} size={10} fill="#475569">Compass red tips follow the field — faint needles mean a weak field</Lbl>
      </LabSvg>
    );
  },
  () => (
    <LabSvg>
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`translate(${60 + (i % 6) * 48} ${70 + Math.floor(i / 6) * 60})`}>
          <rect x="-16" y="-12" width="32" height="24" fill="#f1f5f9" stroke="#cbd5e1" />
          <line x1="-10" y1="0" x2="10" y2="0" stroke={SIGNATURE.red} strokeWidth="3" markerEnd="url(#arr)" />
        </g>
      ))}
      <Lbl x={180} y={200} size={11}>Inside a magnet, tiny domains all point the same way</Lbl>
    </LabSvg>
  ),
  ({ values }) => <LabSvg><Sci eq="Field gets weaker with distance" note={`Strength ${values.strength ?? 70}% at distance ${values.distance ?? 3}`} /></LabSvg>,
);

// ─── microscope-lab ────────────────────────────────────────────────────────────
const MicroscopeLab = tri(
  ({ values, animating }) => (
    <LabSvg>
      <rect x="150" y="40" width="60" height="120" fill="#64748b" rx="4" />
      <circle cx="180" cy="100" r="25" fill="#fff" stroke="#2d70b3" strokeWidth="2" />
      <circle cx="180" cy="100" r="8" fill="#388c46" className={pulse(animating)} />
      <Lbl x={180} y={175}>Magnification ×{values.magnification ?? 100}</Lbl>
    </LabSvg>
  ),
  () => (
    <LabSvg>
      <circle cx="180" cy="110" r="50" fill="#fef9c3" stroke="#ca8a04" />
      <circle cx="165" cy="100" r="6" fill="#388c46" /><circle cx="195" cy="115" r="5" fill="#6042a6" />
      <Lbl x={180} y={180}>Bacteria / cells visible</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Sci eq="Resolution ∝ λ / NA" note="Microscope reveals microscopic world." /></LabSvg>,
);

// ─── acid-base-indicator-lab ───────────────────────────────────────────────────
const AcidBaseLab = tri(
  ({ values, animating, colorHint }) => {
    const { values: m, colorHint: ch } = computeMotion("acid-base-indicator-lab", values);
    const fill = colorHint ?? ch ?? "#22c55e";
    return (
      <LabSvg>
        <path d="M150 45 L175 45 L185 140 L140 140 Z" fill="#e2e8f0" stroke="#94a3b8" />
        <rect x="148" y="80" width="29" height="55" fill={fill} className={animating ? "transition-all duration-500" : ""} />
        <Lbl x={180} y={165}>Indicator colour</Lbl>
        <text x={180} y={190} textAnchor="middle" fontSize={11} fill={fill} fontFamily="system-ui, sans-serif">
          pH = {m.ph?.toFixed?.(1) ?? "—"}
        </text>
      </LabSvg>
    );
  },
  ({ values }) => {
    const ph = values.ph ?? 7;
    return (
      <LabSvg>
        {[...Array(12)].map((_, i) => (
          <text key={i} x={50 + (i % 4) * 70} y={70 + Math.floor(i / 4) * 40} fontSize="14" fill={ph < 7 ? "#c74440" : "#2d70b3"}>{ph < 7 ? "H⁺" : "OH⁻"}</text>
        ))}
      </LabSvg>
    );
  },
  ({ values }) => <LabSvg><Sci eq="pH = −log₁₀[H⁺]" note={`Current pH ${(values.ph ?? 7).toFixed(1)}`} /></LabSvg>,
);

// ─── cell-structure-3d ───────────────────────────────────────────────────────────
const CellStructureLab = tri(
  ({ animating }) => (
    <LabSvg>
      <ellipse cx="180" cy="110" rx="100" ry="65" fill="#fef9c3" stroke="#388c46" strokeWidth="2" />
      <circle cx="180" cy="110" r="28" fill="#6042a6" opacity="0.6" className={pulse(animating)} />
      <Lbl x={180} y={115} fill="#fff">Nucleus</Lbl>
      <ellipse cx="120" cy="90" rx="25" ry="12" fill="#388c46" opacity="0.7" />
      <Lbl x={120} y={95} size={9}>Chloroplast</Lbl>
      <Lbl x={180} y={190}>Plant cell</Lbl>
    </LabSvg>
  ),
  () => (
    <LabSvg>
      <circle cx="180" cy="110" r="60" fill="#fff5f5" stroke="#c74440" />
      <Lbl x={180} y={115}>Nuclear membrane</Lbl>
      <circle cx="180" cy="110" r="20" fill="#6042a6" /><Lbl x={180} y={115} fill="#fff" size={9}>DNA</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Sci eq="Cell = membrane + cytoplasm + organelles" note="Basic unit of life." /></LabSvg>,
);

// ─── crystal-lattice-3d ──────────────────────────────────────────────────────────
const CrystalLatticeLab = tri(
  ({ animating }) => (
    <LabSvg>
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <circle key={`${row}-${col}`} cx={80 + col * 50} cy={60 + row * 45} r="10" fill={col % 2 ? CPK.Na : CPK.Cl} stroke="#1a1a1f" className={animating ? "animate-pulse" : ""} style={{ animationDelay: `${(row + col) * 0.05}s` }} />
        )),
      )}
      <Lbl x={180} y={200}>Ionic lattice (NaCl)</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Ions in fixed positions</Lbl></LabSvg>,
  () => <LabSvg><Sci eq="Metal + Non-metal → Ionic compound" note="Strong electrostatic forces." /></LabSvg>,
);

// ─── combustion-flame-lab ────────────────────────────────────────────────────────
const CombustionFlameLab = tri(
  ({ values, animating }) => {
    const rate = values.rate ?? 50;
    return (
    <LabSvg>
      <rect x="160" y="120" width="40" height="8" fill="#94a3b8" />
      {animating ? (
        <>
          <ellipse cx="180" cy="90" rx="30" ry="35" fill="#e08a2b" opacity="0.8" className="animate-pulse" />
          <ellipse cx="180" cy="75" rx="18" ry="22" fill="#fde047" />
          <ellipse cx="180" cy="60" rx="8" ry="12" fill="#38bdf8" />
        </>
      ) : (
        <ellipse cx="180" cy="100" rx="15" ry="20" fill="#f97316" opacity="0.5" />
      )}
      <Lbl x={180} y={155}>Bunsen flame zones</Lbl>
      <Lbl x={180} y={175} size={9}>Blue inner = hottest | rate {rate}%</Lbl>
    </LabSvg>
    );
  },
  () => <LabSvg><Lbl x={180} y={110}>Fuel vapour + O₂ → CO₂ + H₂O + heat</Lbl></LabSvg>,
  ({ values }) => <LabSvg><Sci eq="Fuel + O₂ → CO₂ + H₂O + Energy" note={`Combustion rate ${values.rate ?? 50}%`} /></LabSvg>,
);

// ─── electrolysis-lab ────────────────────────────────────────────────────────────
const ElectrolysisLab = tri(
  ({ values, animating }) => {
    const { values: m } = computeMotion("electrolysis-lab", values);
    return (
      <LabSvg>
        <rect x="100" y="70" width="160" height="90" fill="#dbeafe" stroke="#2d70b3" rx="4" />
        <rect x="130" y="50" width="8" height="110" fill="#6042a6" />
        <rect x="222" y="50" width="8" height="110" fill="#c74440" />
        <Lbl x={134} y={45} size={9}>Cathode −</Lbl>
        <Lbl x={226} y={45} size={9}>Anode +</Lbl>
        {animating ? (
          <>
            <circle cx="134" cy="100" r="4" fill="#38bdf8" className="animate-bounce" />
            <circle cx="226" cy="100" r="4" fill="#fde047" className="animate-bounce" />
          </>
        ) : null}
        <Lbl x={180} y={180}>Gas: {m.gas_volume?.toFixed?.(1) ?? "—"} mL</Lbl>
      </LabSvg>
    );
  },
  () => <LabSvg><Lbl x={180} y={110}>Ions move to electrodes</Lbl></LabSvg>,
  ({ values }) => {
    const { values: m } = computeMotion("electrolysis-lab", values);
    return <LabSvg><Sci eq="I = V/R" note={`Current ${m.current?.toFixed?.(2) ?? "—"} A`} /></LabSvg>;
  },
);

// ─── force-pressure-lab ──────────────────────────────────────────────────────────
// A block on sand: the same push over a smaller area presses it in deeper.
const ForcePressureLab = tri(
  ({ values, phase = 0 }) => {
    const force = values.force ?? 20;
    const area = values.area ?? 100;
    const p = force / Math.max(1, area);
    const w = 30 + (Math.min(500, area) / 500) * 190;
    const depth = Math.min(34, 3 + p * 22) * (phase ? Math.min(1, 0.6 + 0.4 * Math.sin(Math.min(phase, 1) * Math.PI / 2)) : 1);
    const top = 132 + depth - 40;
    const arrow = 18 + Math.min(70, force / 3);
    return (
      <LabSvg>
        <rect x="30" y="132" width="300" height="70" fill="#fde68a" />
        <path d={`M${180 - w / 2 - 6} 132 Q${180 - w / 2} ${132 + depth} ${180 - w / 2 + 4} ${132 + depth} H${180 + w / 2 - 4} Q${180 + w / 2} ${132 + depth} ${180 + w / 2 + 6} 132`} fill="#f59e0b" opacity="0.35" />
        <rect x={180 - w / 2} y={top} width={w} height="40" rx="4" fill={SIGNATURE.blue} />
        <Lbl x={180} y={top + 25} fill="#fff" size={11}>{area} cm²</Lbl>
        <line x1="180" y1={top - arrow - 4} x2="180" y2={top - 4} stroke={SIGNATURE.red} strokeWidth={2 + force / 60} markerEnd="url(#arr)" />
        <Lbl x={192} y={top - arrow / 2} anchor="start" size={11} fill={SIGNATURE.red}>{force} N</Lbl>
        <Lbl x={340} y={132 + depth} anchor="end" size={10} fill="#92400e">sinks {depth.toFixed(0)} mm</Lbl>
        <Lbl x={180} y={214} size={11} fill={SIGNATURE.blue}>Pressure = Force ÷ Area = {pressureText(p)}</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const p = (values.force ?? 20) / Math.max(1, values.area ?? 100);
    const n = 9;
    return (
      <LabSvg>
        <rect x="60" y="80" width="240" height="30" fill={SIGNATURE.blue} rx="4" />
        {Array.from({ length: n }, (_, i) => (
          <line key={i} x1={75 + i * 26} y1="112" x2={75 + i * 26} y2={118 + Math.min(70, p * 60)} stroke={SIGNATURE.red} strokeWidth="2" markerEnd="url(#arr)" />
        ))}
        <Lbl x={180} y={210} size={11}>Each arrow is the push on 1 cm² — longer arrows mean more pressure</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const p = (values.force ?? 20) / Math.max(1, values.area ?? 100);
    return <LabSvg><Sci eq="P = F ÷ A" note={`${values.force ?? 20} N ÷ ${values.area ?? 100} cm² = ${pressureText(p)}`} /></LabSvg>;
  },
);

// ─── sound-wave-lab ────────────────────────────────────────────────────────────────
// A travelling wave: frequency sets how bunched the waves are (pitch), amplitude their height
// (loudness). The inside view shows air particles squeezing and spreading.
const SoundWaveLab = tri(
  ({ values, phase = 0 }) => {
    const freq = values.frequency ?? 440;
    const amp = (values.amplitude ?? 50) / 100;
    const k = freq / 1400;
    const pts = Array.from({ length: 141 }, (_, i) => {
      const x = 40 + i * 2;
      const y = 110 - Math.sin(i * k * 2 - phase * 6) * 70 * amp;
      return `${x},${y.toFixed(1)}`;
    }).join(" ");
    return (
      <LabSvg>
        <line x1="40" y1="110" x2="322" y2="110" stroke="#cbd5e1" />
        <polyline points={pts} fill="none" stroke={SIGNATURE.blue} strokeWidth="2.5" />
        <Lbl x={180} y={24} size={11}>{freq < 350 ? "low pitch" : freq > 550 ? "high pitch" : "medium pitch"} · {amp > 0.7 ? "loud" : amp < 0.3 ? "soft" : "medium loudness"}</Lbl>
        <Lbl x={180} y={206} size={11} fill="#475569">f = {Math.round(freq)} Hz, wavelength ≈ {(34300 / freq).toFixed(0)} cm</Lbl>
      </LabSvg>
    );
  },
  ({ values, phase = 0 }) => {
    const freq = values.frequency ?? 440;
    const amp = (values.amplitude ?? 50) / 100;
    return (
      <LabSvg>
        {Array.from({ length: 34 }, (_, i) => {
          const x0 = 30 + i * 9;
          const x = x0 + Math.sin(i * (freq / 1400) * 2 - phase * 6) * 7 * amp;
          return [0, 1, 2, 3, 4].map((r) => <circle key={`${i}-${r}`} cx={x} cy={70 + r * 20} r="2.6" fill={SIGNATURE.blue} />);
        })}
        <Lbl x={180} y={190} size={11}>Air particles squeeze together (compressions) and spread out (rarefactions)</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => <LabSvg><Sci eq="speed = frequency × wavelength" note={`343 m/s = ${Math.round(values.frequency ?? 440)} Hz × ${(343 / (values.frequency ?? 440)).toFixed(2)} m`} /></LabSvg>,
);

// ─── solar-system-3d ───────────────────────────────────────────────────────────────
// Inner planets on their orbits; inner ones go round faster (Kepler). Moon circles Earth.
const PLANETS = [
  { name: "Mercury", r: 34, size: 3.5, days: 88, color: "#a8a29e" },
  { name: "Venus", r: 54, size: 5, days: 225, color: "#fbbf24" },
  { name: "Earth", r: 76, size: 5.5, days: 365, color: SIGNATURE.blue },
  { name: "Mars", r: 98, size: 4.5, days: 687, color: SIGNATURE.red },
];

const SolarSystemLab = tri(
  ({ values, phase = 0 }) => {
    const speed = values.speed ?? 3;
    const yearsShown = phase * speed * 0.08;
    return (
      <LabSvg>
        <circle cx="180" cy="110" r="16" fill="#fde047" stroke="#f59e0b" />
        {PLANETS.map((p, i) => {
          const a = -Math.PI / 2 + yearsShown * (365 / p.days) * 2 * Math.PI + i;
          const x = 180 + p.r * Math.cos(a);
          const y = 110 + p.r * 0.62 * Math.sin(a);
          return (
            <g key={p.name}>
              <ellipse cx="180" cy="110" rx={p.r} ry={p.r * 0.62} fill="none" stroke="#cbd5e1" strokeDasharray="3 4" />
              <circle cx={x} cy={y} r={p.size} fill={p.color} />
              {p.name === "Earth" ? (
                <circle cx={x + 11 * Math.cos(yearsShown * 13 * 2 * Math.PI)} cy={y + 11 * Math.sin(yearsShown * 13 * 2 * Math.PI)} r="2" fill="#64748b" />
              ) : null}
              <Lbl x={x} y={y - p.size - 4} size={9}>{p.name}</Lbl>
            </g>
          );
        })}
        <Lbl x={180} y={212} size={10} fill="#475569">{phase ? `About ${yearsShown.toFixed(1)} Earth years shown` : "Not to scale — press Play to set them moving"}</Lbl>
      </LabSvg>
    );
  },
  () => <LabSvg><Lbl x={180} y={110}>The Sun's gravity pulls each planet, bending its path into an orbit</Lbl></LabSvg>,
  () => <LabSvg><Sci eq="Closer to the Sun → shorter year" note="Mercury 88 days · Venus 225 · Earth 365 · Mars 687" /></LabSvg>,
);

// ─── molecule-builder-3d (CPK colors) ───────────────────────────────────────────
const MoleculeBuilderLab = tri(
  ({ animating }) => (
    <LabSvg>
      {/* CPK: O red, H white, C grey — do not remap to signature palette */}
      <line x1="180" y1="80" x2="180" y2="130" stroke="#6b6c76" strokeWidth="4" />
      <circle cx="180" cy="70" r="18" fill={CPK.O} stroke="#1a1a1f" className={pulse(animating)} />
      <Lbl x={180} y={75} fill="#fff">O</Lbl>
      <circle cx="180" cy="140" r="14" fill={CPK.H} stroke="#1a1a1f" />
      <Lbl x={180} y={145}>H</Lbl>
      <circle cx="140" cy="140" r="14" fill={CPK.H} stroke="#1a1a1f" />
      <Lbl x={140} y={145}>H</Lbl>
      <Lbl x={180} y={190}>H₂O — bent shape</Lbl>
    </LabSvg>
  ),
  () => (
    <LabSvg>
      <circle cx="160" cy="100" r="16" fill={CPK.O} /><circle cx="200" cy="100" r="14" fill={CPK.H} />
      <circle cx="180" cy="130" r="14" fill={CPK.H} />
      <Lbl x={180} y={170}>Shared electron pairs (covalent)</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Sci eq="H–O–H bond angle ≈ 104.5°" note="CPK atom colours" /></LabSvg>,
);

// ─── atom-structure-3d ───────────────────────────────────────────────────────────
const AtomStructureLab = tri(
  ({ values, animating }) => (
    <LabSvg>
      <circle cx="180" cy="110" r="8" fill="#6042a6" />
      <Lbl x={180} y={115} size={9}>Nucleus</Lbl>
      <circle cx="180" cy="110" r="35" fill="none" stroke="#2d70b3" strokeDasharray="4 2" className={animating ? "animate-spin" : ""} style={{ transformOrigin: "180px 110px", animationDuration: "6s" }} />
      <circle cx="180" cy="110" r="60" fill="none" stroke="#388c46" strokeDasharray="4 2" />
      <circle cx="215" cy="110" r="4" fill="#2d70b3" className={pulse(animating)} />
      <Lbl x={180} y={190}>Shell {values.shell ?? 2} | Z = {values.atomic_number ?? 6}</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Protons + neutrons in nucleus; electrons in shells</Lbl></LabSvg>,
  () => <LabSvg><Sci eq="2n² electrons per shell (max)" note="Bohr model (simplified)." /></LabSvg>,
);

// ─── gravitation-orbit-simulator ───────────────────────────────────────────────────
const GravitationOrbitLab = tri(
  ({ values, animating }) => (
    <LabSvg>
      <circle cx="180" cy="110" r="20" fill="#fde047" />
      <Lbl x={180} y={115} size={9}>Star</Lbl>
      <ellipse cx="180" cy="110" rx={80 + (values.distance ?? 50)} ry="40" fill="none" stroke="#2d70b3" />
      <circle cx={180 + 80 + (values.distance ?? 50) * 0.5} cy="110" r="12" fill="#388c46" className={animating ? "animate-pulse" : ""} />
      <Lbl x={180} y={190}>Mass ↑ → orbit tighter</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Gravitational pull provides centripetal force</Lbl></LabSvg>,
  ({ values }) => {
    const { values: m } = computeMotion("gravitation-orbit-simulator", values);
    return <LabSvg><Sci eq="v = √(GM/r)" note={`v ≈ ${m.orbital_velocity?.toFixed?.(2) ?? "—"} (rel.)`} /></LabSvg>;
  },
);

// ─── energy-transformation-lab ─────────────────────────────────────────────────────
const EnergyTransformLab = tri(
  ({ animating }) => (
    <LabSvg>
      <circle cx="60" cy="110" r="22" fill="#fde047" className={pulse(animating)} /><Lbl x={60} y={115} size={9}>Sun</Lbl>
      <rect x="110" y="95" width="50" height="30" fill="#388c46" /><Lbl x={135} y={115} size={9}>Panel</Lbl>
      <rect x="180" y="95" width="50" height="30" fill="#2d70b3" /><Lbl x={205} y={115} size={9}>Wire</Lbl>
      <circle cx="280" cy="110" r="18" fill="#fde047" className={animating ? "animate-pulse" : ""} /><Lbl x={280} y={115} size={9}>Bulb</Lbl>
      <path d="M82 110 H110 M160 110 H180 M230 110 H262" stroke="#e08a2b" strokeWidth="2" strokeDasharray="6 4" className={animating ? "animate-pulse" : ""} />
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Energy converts; total conserved (ideal)</Lbl></LabSvg>,
  ({ values }) => {
    const { values: m } = computeMotion("energy-transformation-lab", values);
    return <LabSvg><Sci eq="Efficiency = useful out / total in" note={`η ≈ ${m.efficiency?.toFixed?.(0) ?? "—"}%`} /></LabSvg>;
  },
);

// ─── tissue-explorer-3d ────────────────────────────────────────────────────────────
const TissueExplorerLab = tri(
  ({ animating }) => (
    <LabSvg>
      <rect x="60" y="60" width="80" height="100" fill="#fecaca" stroke="#c74440" className={pulse(animating)} />
      <Lbl x={100} y={115}>Muscle</Lbl>
      <rect x="150" y="60" width="60" height="100" fill="#f5f5f4" stroke="#78716c" />
      <Lbl x={180} y={115}>Bone</Lbl>
      <rect x="220" y="60" width="80" height="100" fill="#bfdbfe" stroke="#2d70b3" />
      <Lbl x={260} y={115}>Epithelial</Lbl>
      <Lbl x={180} y={190}>Animal tissues — real-world colours</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Cells with similar structure &amp; function</Lbl></LabSvg>,
  () => <LabSvg><Sci eq="Tissue → Organ → Organ system" note="Hierarchy in multicellular organisms." /></LabSvg>,
);

// ─── disease-transmission-simulator (factual, non-graphic) ───────────────────────
function HumanFigure({
  x,
  y,
  tint = "#388c46",
  sick = false,
}: {
  x: number;
  y: number;
  tint?: string;
  sick?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="0" cy="-36" r="14" fill={sick ? "#fecaca" : "#fcd9b6"} stroke="#c4a882" />
      <rect x="-13" y="-20" width="26" height="34" rx="7" fill={sick ? "#c74440" : tint} />
      <line x1="-13" y1="-10" x2="-26" y2="6" stroke="#fcd9b6" strokeWidth="6" strokeLinecap="round" />
      <line x1="13" y1="-10" x2="26" y2="6" stroke="#fcd9b6" strokeWidth="6" strokeLinecap="round" />
      <line x1="-6" y1="14" x2="-10" y2="40" stroke="#6042a6" strokeWidth="7" strokeLinecap="round" />
      <line x1="6" y1="14" x2="10" y2="40" stroke="#6042a6" strokeWidth="7" strokeLinecap="round" />
    </g>
  );
}

const DISEASE_MODES = ["Air / cough", "Touch", "Insect bite"] as const;

function DiseasePath({ mode, animating }: { mode: number; animating: boolean }) {
  // Distinct path per mode so the slider change is obvious
  if (mode === 1) {
    return (
      <>
        <path d="M118 100 H242" stroke="#6042a6" strokeWidth="3" markerEnd="url(#arr)" />
        <Lbl x={180} y={88} size={10}>Hands touch</Lbl>
        {animating ? (
          <circle r="7" fill="#c74440">
            <animateMotion dur="1.6s" repeatCount="2" path="M118 100 H242" />
          </circle>
        ) : null}
      </>
    );
  }
  if (mode === 2) {
    return (
      <>
        <path d="M120 70 Q180 20 240 70" fill="none" stroke="#e08a2b" strokeWidth="2.5" strokeDasharray="5 4" markerEnd="url(#arr)" />
        <Lbl x={180} y={38} size={10}>Insect flies</Lbl>
        {/* simple mosquito mark */}
        <ellipse cx="180" cy="48" rx="10" ry="5" fill="#1a1a1f" opacity="0.7" className={animating ? "animate-bounce" : ""} />
        {animating ? (
          <circle r="6" fill="#c74440">
            <animateMotion dur="2s" repeatCount="2" path="M120 70 Q180 20 240 70" />
          </circle>
        ) : null}
      </>
    );
  }
  // air / cough — floating droplets
  return (
    <>
      <path d="M120 85 H240" stroke="#2d70b3" strokeWidth="2.5" strokeDasharray="6 4" markerEnd="url(#arr)" />
      <Lbl x={180} y={72} size={10}>Air droplets</Lbl>
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          cx={140 + i * 35}
          cy={85 - (i % 2) * 10}
          r={4 + (i % 2)}
          fill="#2d70b3"
          opacity="0.85"
          className={animating ? "animate-pulse" : ""}
        />
      ))}
      {animating ? (
        <circle r="6" fill="#c74440">
          <animateMotion dur="1.8s" repeatCount="2" path="M120 85 H240" />
        </circle>
      ) : null}
    </>
  );
}

const DiseaseTransmissionLab = tri(
  ({ values, animating }) => {
    const { values: m } = computeMotion("disease-transmission-simulator", values);
    const mode = Math.min(2, Math.max(0, Math.round(m.mode ?? 0)));
    const label = DISEASE_MODES[mode] ?? DISEASE_MODES[0];
    return (
      <LabSvg>
        <HumanFigure x={90} y={110} tint="#388c46" sick={animating} />
        <HumanFigure x={270} y={110} tint="#2d70b3" sick={animating} />
        <DiseasePath mode={mode} animating={animating} />
        <Lbl x={180} y={175} size={13}>{label}</Lbl>
      </LabSvg>
    );
  },
  ({ values, animating }) => {
    const { values: m } = computeMotion("disease-transmission-simulator", values);
    return (
      <LabSvg>
        <circle cx="120" cy="110" r="18" fill="#c74440" className={animating ? "animate-pulse" : ""} />
        <Lbl x={120} y={115} size={9} fill="#fff">Germ</Lbl>
        <path d="M145 110 H220" stroke="#6042a6" strokeWidth="2" strokeDasharray="4 3" markerEnd="url(#arr)" />
        <circle cx="250" cy="110" r="28" fill="#fcd9b6" stroke="#c4a882" />
        <Lbl x={250} y={115} size={9}>Body</Lbl>
        <Lbl x={180} y={175} size={11}>Tiny germs can enter the body</Lbl>
        <Lbl x={180} y={195} size={10}>Spread chance ≈ {Math.round(m.chance_of_spread ?? 0)}%</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const { values: m } = computeMotion("disease-transmission-simulator", values);
    return (
      <LabSvg>
        <Sci eq="Stop the path → stop the spread" note={`Chance of spread ≈ ${Math.round(m.chance_of_spread ?? 0)}%`} />
      </LabSvg>
    );
  },
);

// ─── periodic-table-explorer ───────────────────────────────────────────────────────
const PeriodicTableLab = tri(
  ({ values }) => {
    const z = values.atomic_number ?? 6;
    return (
      <LabSvg>
        <rect x="120" y="70" width="120" height="80" fill="#fff" stroke="#6042a6" strokeWidth="2" rx="4" />
        <Lbl x={180} y={100} size={20}>{z}</Lbl>
        <Lbl x={180} y={125}>C</Lbl>
        <Lbl x={180} y={145} size={9}>Carbon</Lbl>
        <Lbl x={180} y={190}>Period ↓ Group →</Lbl>
      </LabSvg>
    );
  },
  () => <LabSvg><Lbl x={180} y={110}>Proton number = atomic number</Lbl></LabSvg>,
  () => <LabSvg><Sci eq="Z = proton number" note="Elements arranged by increasing Z." /></LabSvg>,
);

// ─── eye-optics-3d ─────────────────────────────────────────────────────────────────
const EyeOpticsLab = tri(
  ({ animating }) => (
    <LabSvg>
      <ellipse cx="180" cy="110" rx="90" ry="50" fill="#fef3c7" stroke="#ca8a04" />
      <circle cx="220" cy="110" r="18" fill="#fff" stroke="#2d70b3" strokeWidth="2" />
      <Lbl x={220} y={115} size={9}>Lens</Lbl>
      <line x1="40" y1="110" x2="130" y2="110" stroke="#e08a2b" strokeWidth="2" className={pulse(animating)} />
      <line x1="130" y1="110" x2="220" y2="110" stroke="#e08a2b" strokeWidth="1" strokeDasharray="3 2" />
      <Lbl x={180} y={175}>Focus at retina</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Cornea + lens bend light rays</Lbl></LabSvg>,
  ({ values }) => <LabSvg><Sci eq="1/f = 1/u + 1/v" note={`Power ${values.lens_power ?? 20} D (model)`} /></LabSvg>,
);

// ─── electromagnet-induction-lab ───────────────────────────────────────────────────
const ElectromagnetInductionLab = tri(
  ({ animating }) => (
    <LabSvg>
      <rect x="140" y="80" width="80" height="60" fill="none" stroke="#6042a6" strokeWidth="3" rx="8" />
      <Lbl x={180} y={115}>Coil</Lbl>
      <rect x="250" y="95" width="30" height="30" fill="#c74440" className={animating ? "animate-bounce" : ""} />
      <Lbl x={265} y={115} fill="#fff" size={9}>N</Lbl>
      <Lbl x={180} y={175}>Move magnet → induced current</Lbl>
    </LabSvg>
  ),
  () => <LabSvg><Lbl x={180} y={110}>Changing flux induces EMF (Lenz's law)</Lbl></LabSvg>,
  ({ values }) => {
    const { values: m } = computeMotion("electromagnet-induction-lab", values);
    return <LabSvg><Sci eq="ε = −dΦ/dt" note={`Induced I ≈ ${m.induced_current?.toFixed?.(2) ?? "—"} mA`} /></LabSvg>;
  },
);

// ─── friction-lab ────────────────────────────────────────────────────────────────
// A block pushed across a surface: rougher surfaces stop it sooner.
function frictionNumbers(values: Record<string, number>) {
  const { values: m } = computeMotion("friction-lab", values);
  return { rough: values.roughness ?? 3, speed: values.speed ?? 3, mu: m.mu ?? 0.26, stop: m.stopping_distance ?? 1.8 };
}
const SURFACES = ["glass", "polished wood", "wood", "cardboard", "carpet", "sandpaper"];
function surfaceName(rough: number) {
  return SURFACES[Math.min(SURFACES.length - 1, Math.round((rough / 10) * (SURFACES.length - 1)))];
}
const FrictionLab = tri(
  ({ values, phase = 0 }) => {
    const { rough, speed, stop } = frictionNumbers(values);
    const scale = 270 / 20; // 20 m across the track
    const end = 50 + Math.min(270, stop * scale);
    const t = phase ? Math.min(1, phase / 2.5) : 1;
    const x = 50 + (end - 50) * (1 - (1 - t) * (1 - t)); // slows down as it slides
    const bumps = Math.round(rough * 2);
    return (
      <LabSvg>
        <rect x="20" y="150" width="320" height="16" fill={rough > 6 ? "#b45309" : rough > 2 ? "#d6a46b" : "#bfdbfe"} />
        {Array.from({ length: bumps * 6 }, (_, i) => (
          <circle key={i} cx={24 + (i * 320) / (bumps * 6)} cy="150" r={0.8 + rough * 0.18} fill="#78350f" opacity="0.6" />
        ))}
        <rect x={x - 22} y="122" width="44" height="28" rx="3" fill={SIGNATURE.blue} />
        {phase && t < 1 ? <line x1={x - 26} y1="136" x2={x - 50} y2="136" stroke={SIGNATURE.red} strokeWidth="2" markerEnd="url(#arr)" /> : null}
        <line x1="50" y1="182" x2={end} y2="182" stroke="#1a1a1f" strokeDasharray="4 3" />
        <line x1={end} y1="176" x2={end} y2="188" stroke="#1a1a1f" />
        <Lbl x={(50 + end) / 2} y={200} size={11}>stops after {roundForDisplay(stop)} m</Lbl>
        <Lbl x={180} y={40} size={12}>Surface: {surfaceName(rough)} · push {speed} m/s</Lbl>
        <Lbl x={180} y={60} size={10} fill="#6b6c76">Friction (red arrow) acts against the motion</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const rough = values.roughness ?? 3;
    const amp = 1 + rough * 1.6;
    const teeth = (y: number, flip: number) =>
      Array.from({ length: 19 }, (_, i) => `${40 + i * 15},${y + (i % 2 ? amp * flip : 0)}`).join(" ");
    return (
      <LabSvg>
        <polygon points={`40,60 ${teeth(110, 1)} 310,60`} fill={SIGNATURE.blue} opacity="0.75" />
        <polygon points={`40,170 ${teeth(118, -1)} 310,170`} fill="#d6a46b" />
        <Lbl x={180} y={40} size={11}>Magnified: bumps on both surfaces catch on each other</Lbl>
        <Lbl x={180} y={200} size={11}>{rough > 6 ? "Big bumps lock tightly: large friction" : rough > 2 ? "Medium bumps: some friction" : "Smooth: bumps are tiny, little friction"}</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const { speed, mu, stop } = frictionNumbers(values);
    return <LabSvg><Sci eq="stopping distance = v² ÷ (2 μ g)" note={`${speed}² ÷ (2 × ${mu.toFixed(2)} × 9.8) = ${roundForDisplay(stop)} m. Rougher surface → bigger μ → stops sooner.`} /></LabSvg>;
  },
);

// ─── electromagnet-lab ───────────────────────────────────────────────────────────
// A nail wound with wire and joined to cells picks up pins; more turns or cells, more pins.
const ElectromagnetLab = tri(
  ({ values, phase = 0 }) => {
    const turns = values.turns ?? 25;
    const cells = values.cells ?? 1;
    const { values: m } = computeMotion("electromagnet-lab", values);
    const pins = m.pins ?? 0;
    const loops = Math.max(3, Math.round(turns / 5));
    const coilW = 200;
    return (
      <LabSvg>
        <rect x="70" y="92" width="230" height="12" rx="2" fill="#9ca3af" />
        <polygon points="300,92 322,98 300,104" fill="#9ca3af" />
        <rect x="60" y="86" width="12" height="24" rx="2" fill="#6b7280" />
        {Array.from({ length: loops }, (_, i) => {
          const x = 85 + (i * coilW) / loops;
          return <ellipse key={i} cx={x} cy="98" rx={Math.max(1.5, coilW / loops / 2.2)} ry="12" fill="none" stroke="#b45309" strokeWidth="1.6" />;
        })}
        <path d="M85 110 Q85 160 130 160" fill="none" stroke="#b45309" strokeWidth="1.6" />
        <path d={`M${85 + coilW} 110 Q${85 + coilW} 160 230 160`} fill="none" stroke="#b45309" strokeWidth="1.6" />
        {Array.from({ length: cells }, (_, i) => (
          <g key={i}>
            <rect x={130 + i * 25} y="150" width="22" height="20" rx="2" fill="#374151" />
            <rect x={150 + i * 25} y="156" width="3" height="8" fill="#374151" />
          </g>
        ))}
        {Array.from({ length: Math.min(14, pins) }, (_, i) => (
          <line key={i} x1={308 + (i % 4) * 6} y1={106 + Math.floor(i / 4) * 9} x2={312 + (i % 4) * 6} y2={118 + Math.floor(i / 4) * 9} stroke="#4b5563" strokeWidth="1.5" className={phase ? "animate-pulse" : ""} />
        ))}
        <Lbl x={180} y={40} size={12}>{turns} turns · {cells} cell{cells === 1 ? "" : "s"}</Lbl>
        <Lbl x={180} y={60} size={11} fill={SIGNATURE.blue}>Picks up about {pins} pin{pins === 1 ? "" : "s"}</Lbl>
        <Lbl x={180} y={200} size={10} fill="#6b6c76">More turns or more cells → stronger electromagnet</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const turns = values.turns ?? 25;
    const cells = values.cells ?? 1;
    const lines = Math.min(7, 1 + Math.round((turns * cells) / 40));
    return (
      <LabSvg>
        <rect x="120" y="100" width="120" height="20" rx="3" fill="#9ca3af" />
        {Array.from({ length: lines }, (_, i) => {
          const h = 18 + i * 11;
          return <ellipse key={i} cx="180" cy="110" rx={70 + i * 12} ry={h} fill="none" stroke={SIGNATURE.purple} strokeWidth="1.3" opacity={0.9 - i * 0.08} />;
        })}
        <Lbl x={110} y={114} anchor="end" size={11}>S</Lbl>
        <Lbl x={250} y={114} anchor="start" size={11}>N</Lbl>
        <Lbl x={180} y={205} size={11}>Each turn adds its own magnetic field — more lines, stronger magnet</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const turns = values.turns ?? 25;
    const cells = values.cells ?? 1;
    return <LabSvg><Sci eq="strength ∝ turns × current" note={`${turns} turns × ${cells} cell${cells === 1 ? "" : "s"} = ${turns * cells}. Double either one and the strength doubles.`} /></LabSvg>;
  },
);

// ─── liquid-pressure-lab ─────────────────────────────────────────────────────────
// A pipe with a balloon tied at the bottom: a taller water column bulges it more.
const LiquidPressureLab = tri(
  ({ values, phase = 0 }) => {
    const h = values.height ?? 20;
    const { values: m } = computeMotion("liquid-pressure-lab", values);
    const fill = phase ? Math.min(1, phase / 2) : 1;
    const colPx = (Math.min(60, h) / 60) * 120 * fill;
    const bulge = 10 + (Math.min(60, h) / 60) * 30 * fill;
    return (
      <LabSvg>
        <rect x="160" y="30" width="40" height="130" fill="none" stroke="#6b7280" strokeWidth="2" />
        <rect x="161" y={160 - colPx} width="38" height={colPx} fill="#60a5fa" opacity="0.7" />
        <ellipse cx="180" cy={160 + bulge * 0.55} rx={18 + bulge * 0.6} ry={bulge * 0.7} fill="#f472b6" opacity="0.8" />
        <line x1="215" y1={160 - colPx} x2="215" y2="160" stroke="#1a1a1f" markerEnd="url(#arr)" />
        <Lbl x={222} y={160 - colPx / 2} anchor="start" size={11}>{h} cm of water</Lbl>
        <Lbl x={20} y={40} anchor="start" size={11} fill={SIGNATURE.blue}>Pressure at the bottom</Lbl>
        <Lbl x={20} y={56} anchor="start" size={11} fill={SIGNATURE.blue}>≈ {Math.round(m.pressure ?? 0)} Pa</Lbl>
        <Lbl x={180} y={214} size={10} fill="#6b6c76">Taller column → more pressure → bigger bulge</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const h = values.height ?? 20;
    const rows = 5;
    return (
      <LabSvg>
        <rect x="120" y="30" width="120" height="160" fill="#60a5fa" opacity="0.35" />
        {Array.from({ length: rows }, (_, i) => {
          const y = 50 + i * 32;
          const len = 6 + ((i + 1) / rows) * (8 + h / 2);
          return (
            <g key={i}>
              <line x1="120" y1={y} x2={120 - len} y2={y} stroke={SIGNATURE.red} strokeWidth="2" markerEnd="url(#arr)" />
              <line x1="240" y1={y} x2={240 + len} y2={y} stroke={SIGNATURE.red} strokeWidth="2" markerEnd="url(#arr)" />
            </g>
          );
        })}
        <Lbl x={180} y={210} size={11}>Deeper water carries the weight of more water above it</Lbl>
      </LabSvg>
    );
  },
  ({ values }) => {
    const h = values.height ?? 20;
    const p = (1000 * 9.8 * h) / 100;
    return <LabSvg><Sci eq="P = h × ρ × g" note={`${h / 100} m × 1000 kg/m³ × 9.8 m/s² = ${Math.round(p)} Pa. Width of the pipe does not matter.`} /></LabSvg>;
  },
);

// ─── heredity-punnett-lab ──────────────────────────────────────────────────────────
const HeredityPunnettLab = tri(
  ({ values }) => {
    const dom = values.dominant ?? 75;
    return (
      <LabSvg>
        <rect x="100" y="60" width="160" height="100" fill="#fff" stroke="#388c46" strokeWidth="2" />
        <line x1="180" y1="60" x2="180" y2="160" stroke="#388c46" />
        <line x1="100" y1="110" x2="260" y2="110" stroke="#388c46" />
        <Lbl x={140} y={90} size={10}>T</Lbl><Lbl x={220} y={90} size={10}>t</Lbl>
        <Lbl x={140} y={140} size={10}>T</Lbl><Lbl x={220} y={140} size={10}>t</Lbl>
        <Lbl x={180} y={190}>Dominant trait ≈ {dom}%</Lbl>
      </LabSvg>
    );
  },
  () => <LabSvg><Lbl x={180} y={110}>Alleles on chromosome pairs</Lbl></LabSvg>,
  () => <LabSvg><Sci eq="Punnett square → genotype ratios" note="T = tall, t = short (example)" /></LabSvg>,
);

// ─── SVG defs + registry ───────────────────────────────────────────────────────────
function LabFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full h-full min-h-[240px] flex items-center justify-center p-2">
      {children}
    </div>
  );
}

function wrapLab(Lab: LabFn): LabFn {
  return (p) => (
    <LabFrame>
      <Lab {...p} />
    </LabFrame>
  );
}

const BASE_RENDERERS: Record<string, LabFn> = {
  "human-body-basics": HumanBodyBasicsLab,
  "plant-anatomy-lab": PlantAnatomyLab,
  "animal-habitat-explorer": AnimalHabitatLab,
  "concept-explorer": ConceptExplorerLab,
  "food-chain-simple": FoodChainLab,
  "water-cycle-animator": WaterCycleLab,
  "human-body-system-3d": HumanBodySystemLab,
  "life-cycle-animator": LifeCycleLab,
  "weather-climate-simulator": WeatherClimateLab,
  "simple-machines-lab": SimpleMachinesLab,
  "states-of-matter-lab": StatesOfMatterLab,
  "ecosystem-lab": EcosystemLab,
  "material-sorting-lab": MaterialSortingLab,
  "separation-techniques-lab": SeparationLab,
  "reaction-simulator": ReactionSimulatorLab,
  "motion-grapher": MotionGrapherLab,
  "light-optics-bench": LightOpticsLab,
  "circuit-builder": CircuitBuilderLab,
  "electricity-circuit-lab": CircuitBuilderLab,
  "magnet-field-visualizer": MagnetFieldLab,
  "microscope-lab": MicroscopeLab,
  "acid-base-indicator-lab": AcidBaseLab,
  "titration-lab": AcidBaseLab,
  "cell-structure-3d": CellStructureLab,
  "crystal-lattice-3d": CrystalLatticeLab,
  "combustion-flame-lab": CombustionFlameLab,
  "electrolysis-lab": ElectrolysisLab,
  "force-pressure-lab": ForcePressureLab,
  "sound-wave-lab": SoundWaveLab,
  "solar-system-3d": SolarSystemLab,
  "molecule-builder-3d": MoleculeBuilderLab,
  "atom-structure-3d": AtomStructureLab,
  "gravitation-orbit-simulator": GravitationOrbitLab,
  "energy-transformation-lab": EnergyTransformLab,
  "tissue-explorer-3d": TissueExplorerLab,
  "disease-transmission-simulator": DiseaseTransmissionLab,
  "periodic-table-explorer": PeriodicTableLab,
  "eye-optics-3d": EyeOpticsLab,
  "electromagnet-induction-lab": ElectromagnetInductionLab,
  "electromagnet-lab": ElectromagnetLab,
  "friction-lab": FrictionLab,
  "liquid-pressure-lab": LiquidPressureLab,
  "heredity-punnett-lab": HeredityPunnettLab,
};

export const SCIENCE_LAB_RENDERERS: Record<string, React.FC<LabProps>> = Object.fromEntries(
  Object.entries(BASE_RENDERERS).map(([k, fn]) => [k, wrapLab(fn)]),
);

export function ScienceLabScene(props: LabProps & { experimentType: string }) {
  const Lab = SCIENCE_LAB_RENDERERS[props.experimentType];
  if (!Lab) {
    if (import.meta.env.DEV) {
      console.warn(`[science-lab] unknown experimentType: ${props.experimentType}`);
    }
    return null;
  }
  return <Lab {...props} />;
}
