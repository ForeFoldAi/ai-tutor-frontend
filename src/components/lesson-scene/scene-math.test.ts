/**
 * Lesson scenes: the frontend must show exactly the numbers the backend checked.
 * Run: npx tsx src/components/lesson-scene/scene-math.test.ts
 * Fixtures come from app/services/lesson_scene.py (build_scene) — regenerate them when templates change.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SERVER_TEMPLATES, checkScene, computeValues, fillCaption, isUsableScene, type LessonScene } from "./scene-math";
import { SCENE_RENDERERS } from "./scene-registry";

const here = dirname(fileURLToPath(import.meta.url));
const scenes = JSON.parse(readFileSync(join(here, "__fixtures__/backend-scenes.json"), "utf8")) as LessonScene[];

let checks = 0;
for (const scene of scenes) {
  assert.ok(isUsableScene(scene), `${scene.template} should be usable`);
  const fe = computeValues(scene.template, scene.params);
  for (const [k, v] of Object.entries(scene.values)) {
    assert.deepEqual(
      typeof v === "number" || Array.isArray(v) ? fe[k] : String(fe[k]),
      v,
      `${scene.template}.${k}: frontend ${JSON.stringify(fe[k])} vs backend ${JSON.stringify(v)}`,
    );
    checks++;
  }
  for (const cap of scene.steps) {
    const filled = fillCaption(cap, fe);
    assert.ok(!/\{\w+\}/.test(filled), `unfilled placeholder in ${scene.template}: ${filled}`);
    checks++;
  }
}

// Server-built scenes: usable, and every caption placeholder fills from the scene's own values.
const serverScenes = JSON.parse(readFileSync(join(here, "__fixtures__/server-scenes.json"), "utf8")) as LessonScene[];
for (const scene of serverScenes) {
  assert.ok(isUsableScene(scene), `${scene.template} should be usable`);
  assert.ok(SCENE_RENDERERS[scene.template], `${scene.template} has no renderer`);
  for (const cap of scene.steps) {
    assert.ok(!/\{\w+\}/.test(fillCaption(cap, scene.values)), `unfilled placeholder in ${scene.template}: ${cap}`);
    checks++;
  }
}
assert.equal(new Set(serverScenes.map((s) => s.template)).size, SERVER_TEMPLATES.length, "one fixture per server template");

// Slider sweeps: every reachable slider position still passes the checks.
for (let L = 1; L <= 12; L++)
  for (let W = 1; W <= 10; W++) assert.ok(checkScene("rect_area_grid", computeValues("rect_area_grid", { length: L, width: W })));
for (let a = 8; a <= 35; a++)
  assert.ok(checkScene("square_dissection", computeValues("square_dissection", { side: 6, angle: a })), `angle ${a}`);
for (let b = 2; b <= 12; b++)
  for (let ap = 0; ap <= b; ap++)
    assert.ok(checkScene("triangle_half_rect", computeValues("triangle_half_rect", { base: b, height: 5, apex: ap })));
for (let L = 1; L <= 9; L++) assert.ok(checkScene("same_perimeter", computeValues("same_perimeter", { perimeter: 20, length: L })));

// A wrong scene is refused.
assert.equal(isUsableScene({ template: "path_area", steps: ["x"], params: { outer_length: 5, outer_width: 5, inner_length: 6, inner_width: 2 } }), false);
assert.equal(isUsableScene({ template: "made_up", steps: ["x"], params: {} }), false);

// The 2 + 3 + 4 + 5 case lands on 14 with every hop.
const nl = computeValues("number_line_jumps", { start: 2, jumps: [3, 4, 5] });
assert.deepEqual(nl.stops, [2, 5, 9, 14]);

console.log(`lesson-scene: all checks passed (${checks} backend values and captions matched)`);
