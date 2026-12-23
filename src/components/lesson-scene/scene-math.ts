/**
 * Lesson scenes: the numbers behind each picture.
 *
 * The backend (`app/services/lesson_scene.py`) checks a scene before it is sent. When the
 * student moves a slider, the same formulas run here so the caption and the picture keep
 * showing the same numbers. `checkScene` re-runs the claims on every change; a scene that
 * fails is hidden rather than shown wrong.
 */

export type SceneTemplate =
  | "rect_area_grid"
  | "triangle_half_rect"
  | "parallelogram_to_rect"
  | "path_area"
  | "square_dissection"
  | "number_line_jumps"
  | "same_perimeter"
  | "fraction_bar";

export type SceneParams = Record<string, number | string | number[]>;
export type SceneValues = Record<string, number | string | number[]>;

export interface LessonSceneSlider {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
}

/** Templates drawn here whose slider values the server recomputes ("live" scenes). */
export const SERVER_TEMPLATES = [
  "process_steps", "sort_groups", "compare_two", "parts_walkthrough", "formula",
  "place_value_blocks", "array_multiply", "equal_share", "measure_compare", "clock_time", "money_count",
  "growing_pattern", "fraction_op", "percent_grid", "ratio_bar", "balance_equation", "function_graph",
  "angle_sum_triangle", "parallel_angles", "pythagoras_squares", "circle_sectors", "cuboid_cubes",
  "coordinate_points", "trig_ratios", "exponent_repeat", "bar_chart",
  "motion_sim", "refraction_sim", "reflection_sim", "circuit_sim", "particles_sim", "wave_sim",
  "lens_sim", "probability_sim", "lever_sim", "ph_scale",
  // Drawn from server-computed primitives (scene-renderers-geo.tsx), plus cube_number (cube stack).
  "geometry_basics", "angle_types", "shape_sides", "symmetry", "solid_shapes", "quadrilateral_props",
  "congruent_triangles", "circle_theorem", "construction", "similar_triangles", "heights_distances",
  "section_point", "shadow_sim", "factor_tree", "hcf_lcm", "prime_sieve", "divisibility", "decimal_place",
  "rational_line", "sqrt_spiral", "algebra_tiles", "matchstick_pattern", "pictograph", "pie_chart", "histogram",
  "unit_convert", "time_elapsed", "atom_model", "periodic_table", "chemical_equation", "molecule", "solar_system",
  "magnet_field", "forces_sim", "friction_sim", "heat_transfer", "prism_sim", "punnett_square", "cube_number",
  "place_value_chart", "fraction_multiply", "solid_views", "polynomial_theorem", "euclid_postulates", "division_lemma", "trig_identity", "circle_segment", "combined_solid", "money", "calendar_month", "position_words", "ruler_measure", "thermometer", "indicator_test", "electric_heating", "eye_vision", "free_fall", "allotropes", "natural_phenomena", "bar_model", "bio_figure", "mirror_image",
  "solve_equation", "percent_change", "round_number", "standard_form", "recurring_decimal", "compare_numbers",
  "toggle_lockers", "factor_pairs", "square_tiles", "last_digit", "square_between", "repeated_percent", "mean_level", "diagonal_shapes", "scale_shape", "power_ladder",
] as const;
export type ServerTemplate = (typeof SERVER_TEMPLATES)[number];

export interface LessonScene {
  template: SceneTemplate | ServerTemplate;
  /** Slider changes are rebuilt and re-checked by the server (POST /auth/lesson-scene). */
  live?: boolean;
  /** Class the scene was checked for; sent back when a live slider asks for a rebuild. */
  classLevel?: string;
  title: string;
  band: "early" | "middle" | "upper";
  params: SceneParams;
  values: SceneValues;
  steps: string[];
  sliders: LessonSceneSlider[];
  checks?: string[];
}

export const SCENE_TEMPLATES: SceneTemplate[] = [
  "rect_area_grid",
  "triangle_half_rect",
  "parallelogram_to_rect",
  "path_area",
  "square_dissection",
  "number_line_jumps",
  "same_perimeter",
  "fraction_bar",
];

/** Whole numbers stay whole; others get at most 2 decimals (same as the backend). */
export function fmt(x: number): string {
  if (Math.abs(x - Math.round(x)) < 1e-9) return String(Math.round(x));
  return x.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Recompute every value a caption or picture shows from the (possibly slider-changed) params. */
export function computeValues(template: SceneTemplate, p: SceneParams): SceneValues {
  switch (template) {
    case "rect_area_grid": {
      const L = num(p.length, 1);
      const W = num(p.width, 1);
      return { length: L, width: W, area: L * W };
    }
    case "triangle_half_rect": {
      const b = num(p.base, 2);
      const h = num(p.height, 2);
      const apex = clamp(num(p.apex, b / 2), 0, b);
      return { base: b, height: h, apex, rect: fmt(b * h), area: fmt((b * h) / 2) };
    }
    case "parallelogram_to_rect": {
      const b = num(p.base, 3);
      const h = num(p.height, 2);
      const slant = clamp(num(p.slant, 1), 1, Math.max(1, b - 1));
      return { base: b, height: h, slant, area: b * h };
    }
    case "path_area": {
      const OL = num(p.outer_length), OW = num(p.outer_width);
      const IL = num(p.inner_length), IW = num(p.inner_width);
      return {
        outer_length: OL, outer_width: OW, inner_length: IL, inner_width: IW,
        outer: OL * OW, inner: IL * IW, path: OL * OW - IL * IW,
      };
    }
    case "square_dissection": {
      const side = num(p.side, 6);
      const angle = num(p.angle, 22);
      const t = (angle * Math.PI) / 180;
      return {
        side, angle,
        pieces: fmt(side * side),
        // Round the big square, then take the hole from it, so big − hole = pieces on screen.
        big: fmt(Math.round((side / Math.cos(t)) ** 2 * 100) / 100),
        hole: fmt(Math.round(((Math.round((side / Math.cos(t)) ** 2 * 100) / 100) - side * side) * 100) / 100),
      };
    }
    case "number_line_jumps": {
      const start = num(p.start);
      const jumps = Array.isArray(p.jumps) ? p.jumps.map((j) => num(j)) : [];
      const stops = [start];
      for (const j of jumps) stops.push(stops[stops.length - 1] + j);
      return { start, end: stops[stops.length - 1], stops };
    }
    case "same_perimeter": {
      const P = num(p.perimeter, 20);
      const half = P / 2;
      const L = clamp(num(p.length, half - 1), 1, half - 1);
      let best = 0;
      for (let l = 1; l < half; l++) best = Math.max(best, l * (half - l));
      return { perimeter: P, length: L, width: half - L, area: L * (half - L), best };
    }
    case "fraction_bar": {
      const d = clamp(num(p.denominator, 1), 1, 12);
      const n = clamp(num(p.numerator, 0), 0, d);
      return { numerator: n, denominator: d, percent: fmt((100 * n) / d) };
    }
  }
}

/** Fill `{name}` placeholders. A placeholder with no value is left visible so tests catch it. */
export function fillCaption(caption: string, values: SceneValues): string {
  return caption.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const v = values[key];
    if (v === undefined || Array.isArray(v)) return whole;
    return typeof v === "number" ? fmt(v) : String(v);
  });
}

/** The same claims the backend checks. Any `false` means: do not show this picture. */
export function checkScene(template: SceneTemplate, v: SceneValues): boolean {
  const n = (k: string) => num(v[k]);
  const close = (a: number, b: number) => Math.abs(a - b) < 0.02;
  switch (template) {
    case "rect_area_grid":
      return n("length") >= 1 && n("width") >= 1 && n("area") === n("length") * n("width");
    case "triangle_half_rect":
      return close(n("area") * 2, n("rect")) && close(n("rect"), n("base") * n("height"));
    case "parallelogram_to_rect":
      return n("slant") < n("base") && n("area") === n("base") * n("height");
    case "path_area":
      return (
        n("inner_length") < n("outer_length") &&
        n("inner_width") < n("outer_width") &&
        n("path") === n("outer") - n("inner") &&
        n("path") > 0
      );
    case "square_dissection":
      return close(n("big") - n("hole"), n("pieces")) && close(n("pieces"), n("side") ** 2);
    case "number_line_jumps": {
      const stops = Array.isArray(v.stops) ? v.stops : [];
      return stops.length >= 2 && stops[stops.length - 1] === n("end");
    }
    case "same_perimeter":
      return 2 * (n("length") + n("width")) === n("perimeter") && n("area") === n("length") * n("width");
    case "fraction_bar":
      return n("numerator") >= 0 && n("numerator") <= n("denominator") && n("denominator") >= 1;
  }
}

/** A scene from the server is usable only when its template is known and its checks pass. */
export function isClientComputed(t: string): t is SceneTemplate {
  return (SCENE_TEMPLATES as string[]).includes(t);
}

export function isUsableScene(scene: unknown): scene is LessonScene {
  if (!scene || typeof scene !== "object") return false;
  const s = scene as Partial<LessonScene>;
  if (!s.template || !Array.isArray(s.steps) || !s.steps.length || !s.params) return false;
  if (isClientComputed(s.template)) return checkScene(s.template, computeValues(s.template, s.params));
  // Server-built templates arrive already checked; the frontend only needs to know how to draw them.
  return (SERVER_TEMPLATES as readonly string[]).includes(s.template) && !!s.values;
}
