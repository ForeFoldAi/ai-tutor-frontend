import { cn } from "@/lib/utils";
import { PALETTES } from "@/components/math-lesson/design-tokens";
import { subjectAccent } from "./science-tokens";

const CANVAS = PALETTES["technical-9to10"];

interface LabChromeProps {
  title: string;
  learningObjective?: string;
  observation?: string;
  why?: string;
  equation?: string;
  subject?: string;
  children: React.ReactNode;
  className?: string;
  /** Dock header already shows title — skip duplicate chrome. */
  hideChrome?: boolean;
}

export function LabChrome({
  title,
  learningObjective,
  observation,
  why,
  equation,
  subject,
  children,
  className,
  hideChrome = false,
}: LabChromeProps) {
  const accent = subjectAccent(subject);

  return (
    <div className={cn("min-w-0 max-w-full overflow-x-hidden", className)}>
      {!hideChrome ? (
        <div className="mb-3 space-y-1">
          <h4 className="font-semibold text-[15px]" style={{ color: CANVAS.text }}>
            {title}
          </h4>
          {learningObjective ? (
            <p className="text-sm leading-relaxed" style={{ color: CANVAS.muted }}>
              {learningObjective}
            </p>
          ) : null}
        </div>
      ) : null}
      {observation ? (
        // Plain text update — do NOT key AnimatePresence on observation.
        // During Play, values tween every frame and remounting this line flickers.
        <p
          className={cn("text-sm leading-snug", hideChrome ? "mb-2" : "mb-0")}
          style={{ color: accent }}
        >
          {observation}
        </p>
      ) : null}

      <div
        className="relative min-h-[200px] overflow-hidden rounded-xl bg-white"
        style={{ border: `1px solid ${CANVAS.gridLine}` }}
      >
        {children}
      </div>

      {(why || equation) && (
        <div className="mt-3 space-y-1">
          {equation ? (
            <p className="text-sm font-medium" style={{ color: CANVAS.text }}>
              {equation}
            </p>
          ) : null}
          {why ? (
            <p className="text-sm leading-relaxed" style={{ color: CANVAS.muted }}>
              {why}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
