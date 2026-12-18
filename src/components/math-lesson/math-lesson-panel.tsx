import { PanelErrorBoundary } from "@/components/panel-error-boundary";
import { useState } from "react";
import {
  ChevronRight,
  HelpCircle,
  Lightbulb,
  AlertTriangle,
  ClipboardList,
  Compass,
  Hand,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { renderMathExpression, renderTutorText } from "@/lib/render-tutor-text";
import type { MathLesson, WorkedSolution } from "@/types/math-lesson";
import { MathInteractiveVisualization } from "./math-interactive-visualization";
import { SIGNATURE } from "./design-tokens";

interface MathLessonPanelProps {
  lesson: MathLesson;
  /** Extra classes on the workspace root (dock panel). */
  className?: string;
  /** When true, skip the title/blurb chrome (dock header already shows it). */
  docked?: boolean;
}

function HintProgressive({ hints }: { hints: string[][] }) {
  const [revealed, setRevealed] = useState<Record<number, number>>({});

  return (
    <div className="space-y-3">
      {hints.map((levelHints, levelIdx) => {
        const shown = revealed[levelIdx] ?? 0;
        const labels = ["Easy", "Medium", "Hard", "Challenge"];
        return (
          <div key={levelIdx} className="rounded-lg border border-border/60 bg-muted/20 p-3">
            <p className="text-xs font-semibold text-foreground/80 mb-2">
              {labels[levelIdx] ?? `Level ${levelIdx + 1}`} hints
            </p>
            <ul className="space-y-1.5">
              {levelHints.slice(0, shown).map((h, i) => (
                <li key={i} className="text-xs text-foreground/85 flex gap-2">
                  <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-500 mt-0.5" />
                  {h}
                </li>
              ))}
            </ul>
            {shown < levelHints.length ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-2 h-7 text-xs"
                onClick={() => setRevealed((r) => ({ ...r, [levelIdx]: shown + 1 }))}
              >
                <HelpCircle className="h-3.5 w-3.5 mr-1" />
                Need a hint?
              </Button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function AssessmentBlock({ questions }: { questions: MathLesson["assessment"] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!questions?.length) return null;

  return (
    <div className="space-y-2">
      {questions.map((q, i) => (
        <div key={i} className="rounded-lg border border-border/60 overflow-hidden">
          <button
            type="button"
            className="w-full flex items-start gap-2 px-3 py-2.5 text-left text-sm hover:bg-muted/30 transition-colors"
            onClick={() => setOpen(open === i ? null : i)}
          >
            <ChevronRight
              className={cn(
                "h-4 w-4 shrink-0 mt-0.5 text-muted-foreground transition-transform",
                open === i && "rotate-90",
              )}
            />
            <span>
              <span className="text-muted-foreground mr-1.5">{i + 1}.</span>
              {q.question}
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}

/** The worked-solution card is always white, so its text colours must not follow the dark theme. */
const CARD_MUTED = "#5b5b66";

function WorkedSolutionCard({ ws }: { ws: WorkedSolution }) {
  const steps = ws.steps ?? [];
  const [shown, setShown] = useState(steps.length ? 1 : 0);
  const all = shown >= steps.length;
  return (
    <section
      className="rounded-xl border bg-white p-3 space-y-2.5"
      style={{ borderColor: `${SIGNATURE.blue}33` }}
      aria-label={`Worked solution: ${ws.title}`}
      data-testid="worked-solution"
    >
      <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: SIGNATURE.blue }}>
        <ClipboardList className="h-4 w-4" />
        {renderMathExpression(ws.title)}
      </div>
      {ws.given?.length ? (
        <div className="flex flex-wrap gap-1.5 text-xs">
          <span className="font-medium self-center" style={{ color: CARD_MUTED }}>Given</span>
          {ws.given.map((g, i) => (
            <span
              key={i}
              className="rounded-md border px-2.5 py-1 tabular-nums"
              style={{ borderColor: "#e4e4ea", background: "#f4f4f7", color: "#1a1a1f" }}
            >
              {renderMathExpression(g.label)} = <strong>{renderMathExpression(g.value)}</strong>
            </span>
          ))}
        </div>
      ) : null}
      <div
        className="rounded-lg px-3 py-2 text-center"
        style={{ background: `${SIGNATURE.blue}0c` }}
      >
        <div className="text-[11px] font-medium mb-0.5" style={{ color: CARD_MUTED }}>Formula</div>
        <div className="text-base font-bold tracking-wide tabular-nums sm:text-lg" style={{ color: "#1a1a1f" }}>
          {renderMathExpression(ws.formula)}
        </div>
      </div>
      {steps.length ? (
        <ol className="space-y-2.5">
          {steps.slice(0, shown).map((st, i) => (
            <li key={i} className="flex gap-3 items-start">
              <span
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{ background: SIGNATURE.blue }}
              >
                {i + 1}
              </span>
              <div className="min-w-0">
                <div className="text-xs leading-snug" style={{ color: CARD_MUTED }}>{renderTutorText(st.text)}</div>
                <div className="text-sm sm:text-base font-semibold tabular-nums mt-0.5" style={{ color: "#1a1a1f" }}>
                  {renderMathExpression(st.show)}
                  {st.result ? (
                    <>
                      {" = "}
                      <span style={{ color: st.result === "?" ? SIGNATURE.orange : SIGNATURE.green }}>
                        {st.result === "?" ? "? (your turn)" : renderMathExpression(st.result)}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      {steps.length > 1 ? (
        <div className="flex flex-wrap gap-2 pt-0.5">
          <Button type="button" size="sm" onClick={() => setShown((n) => Math.min(steps.length, n + 1))} disabled={all}>
            {all ? "All steps shown" : "Next step"}
          </Button>
          {!all ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setShown(steps.length)}>
              Show all
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function mathLessonTitle(lesson: MathLesson): string {
  return lesson.conceptName?.trim() || lesson.visualization?.title?.trim() || "Interactive lab";
}

export function mathLessonBlurb(lesson: MathLesson): string {
  return (
    lesson.learningObjective?.trim() ||
    lesson.guidedExploration?.[0]?.trim() ||
    lesson.visualization?.description?.trim() ||
    "Explore this idea hands-on."
  );
}

/** Full interactive workspace — used inside the side dock, not in the chat stream. */
export function MathLessonWorkspace({ lesson, className, docked = false }: MathLessonPanelProps) {
  const practice = lesson.practiceMode;
  const practiceLevels = [
    { key: "easy", label: "Easy", text: practice?.easy },
    { key: "medium", label: "Medium", text: practice?.medium },
    { key: "hard", label: "Hard", text: practice?.hard },
    { key: "challenge", label: "Challenge", text: practice?.challenge },
  ].filter((p) => p.text?.trim());
  const title = mathLessonTitle(lesson);
  const blurb = mathLessonBlurb(lesson);

  return (
    <div className={cn(docked ? "space-y-3" : "space-y-4", className)} data-testid="math-lesson-panel">
      {!docked ? (
        <header className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: SIGNATURE.blue }}>
            <Hand className="h-3.5 w-3.5" />
            Try it yourself
          </div>
          <h3 className="text-base font-semibold tracking-tight text-foreground leading-snug">{title}</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">{blurb}</p>
        </header>
      ) : null}

      {lesson.workedSolution?.formula ? <WorkedSolutionCard ws={lesson.workedSolution} /> : null}

      {lesson.visualization ? (
        <MathInteractiveVisualization
          key={`${lesson.visualization.visualizationType}-${lesson.visualization.initialShape || ""}-${lesson.visualization.showDiagonals ? "d" : ""}`}
          spec={lesson.visualization}
          classLevel={lesson.classLevel}
          hideChrome={docked}
        />
      ) : null}

      {lesson.guidedExploration && lesson.guidedExploration.length > 0 ? (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold flex items-center gap-1.5 text-muted-foreground">
            <Compass className="h-3.5 w-3.5" />
            Guided exploration
          </h4>
          <ol className="list-decimal pl-5 space-y-1.5 text-sm text-foreground">
            {lesson.guidedExploration.map((prompt, i) => (
              <li key={i} className="leading-relaxed">
                {prompt}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {practiceLevels.length > 0 ? (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold flex items-center gap-1.5 text-muted-foreground">
            <ClipboardList className="h-3.5 w-3.5" />
            Practice
          </h4>
          <div className="grid gap-2 sm:grid-cols-2">
            {practiceLevels.map((p) => (
              <div
                key={p.key}
                className="rounded-lg border px-3 py-2.5 text-sm bg-muted/15"
                style={{
                  borderColor:
                    p.key === "easy"
                      ? `${SIGNATURE.green}44`
                      : p.key === "medium"
                        ? `${SIGNATURE.blue}44`
                        : p.key === "hard"
                          ? `${SIGNATURE.orange}44`
                          : `${SIGNATURE.red}44`,
                }}
              >
                <p className="text-[11px] font-semibold mb-1 text-muted-foreground">{p.label}</p>
                <div className="text-xs leading-relaxed text-foreground">{renderTutorText(p.text!)}</div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {lesson.commonMistakes && lesson.commonMistakes.length > 0 ? (
        <section
          className="rounded-xl border px-3.5 py-3 space-y-2"
          style={{ borderColor: `${SIGNATURE.red}33`, background: `${SIGNATURE.red}08` }}
        >
          <h4 className="text-xs font-semibold flex items-center gap-1.5" style={{ color: SIGNATURE.red }}>
            <AlertTriangle className="h-3.5 w-3.5" />
            Watch out for
          </h4>
          <ul className="space-y-1.5 list-disc pl-4 text-sm text-foreground">
            {lesson.commonMistakes.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {lesson.aiHints && lesson.aiHints.length > 0 ? (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold flex items-center gap-1.5 text-muted-foreground">
            <Lightbulb className="h-3.5 w-3.5" />
            Hints
          </h4>
          <HintProgressive hints={lesson.aiHints} />
        </section>
      ) : null}

      {lesson.assessment && lesson.assessment.length > 0 ? (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold flex items-center gap-1.5 text-muted-foreground">
            <ClipboardList className="h-3.5 w-3.5" />
            Check your understanding
          </h4>
          <AssessmentBlock questions={lesson.assessment} />
        </section>
      ) : null}
    </div>
  );
}

/** @deprecated Prefer TutorLabDock + MathLessonWorkspace. Kept for any leftover inline mounts. */
export function MathLessonPanel(props: MathLessonPanelProps) {
  return (
    <PanelErrorBoundary label="MathLessonPanel">
      <MathLessonWorkspace {...props} />
    </PanelErrorBoundary>
  );
}
