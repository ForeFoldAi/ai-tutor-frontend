/**
 * Dev-only review page: every lesson-scene template, built and checked by the backend.
 * Open http://localhost:3000/scene-preview.html while `npm run dev` runs. Not part of the app build.
 */
import { createRoot } from "react-dom/client";
import "@/index.css";

import { MathInteractiveVisualization } from "@/components/math-lesson/math-interactive-visualization";
import type { LessonScene } from "@/components/lesson-scene/scene-math";
import clientScenes from "@/components/lesson-scene/__fixtures__/backend-scenes.json";
import serverScenes from "@/components/lesson-scene/__fixtures__/server-scenes.json";

const scenes = [...clientScenes, ...serverScenes] as unknown[];

const classFor: Record<string, string> = { early: "Class 2", middle: "Class 6", upper: "Class 9" };

function Preview() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 p-6">
      <h1 className="text-xl font-semibold">Lesson scenes ({scenes.length})</h1>
      {(scenes as unknown as LessonScene[]).map((scene, i) => {
        const classLevel = classFor[scene.band] ?? "Class 6";

        return (
          <section key={i} className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {i + 1}. {scene.template} · {scene.classLevel ? `Class ${scene.classLevel}` : classLevel}
            </p>
            <MathInteractiveVisualization
              classLevel={classLevel}
              spec={{ visualizationType: "lesson-scene", title: scene.title, renderMode: "2d", lessonScene: scene }}
            />
          </section>
        );
      })}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Preview />);
