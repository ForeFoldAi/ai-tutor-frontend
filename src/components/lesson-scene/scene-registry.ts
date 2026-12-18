/** Every template the player can draw: the 8 client-computed ones plus the server-built ones. */
import type { JSX } from "react";
import { BASE_RENDERERS, type RendererProps } from "./scene-renderers";
import { TEXT_RENDERERS } from "./scene-renderers-text";
import { MATHS_RENDERERS } from "./scene-renderers-maths";
import { SIM_RENDERERS } from "./scene-renderers-sims";
import { GEO_RENDERERS } from "./scene-renderers-geo";
import type { SceneTemplate, ServerTemplate } from "./scene-math";

export const SCENE_RENDERERS: Record<SceneTemplate | ServerTemplate, (props: RendererProps) => JSX.Element> = {
  ...BASE_RENDERERS,
  ...TEXT_RENDERERS,
  ...MATHS_RENDERERS,
  ...SIM_RENDERERS,
  ...GEO_RENDERERS,
  cube_number: MATHS_RENDERERS.cuboid_cubes,
};
