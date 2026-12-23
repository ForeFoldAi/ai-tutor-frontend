import { useEffect, useState } from "react";
import { PanelErrorBoundary } from "@/components/panel-error-boundary";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { MathLesson } from "@/types/math-lesson";
import type { ScienceExperiment } from "@/types/science-experiment";
import {
  MathLessonWorkspace,
  mathLessonBlurb,
  mathLessonTitle,
} from "@/components/math-lesson/math-lesson-panel";
import {
  ScienceExperimentWorkspace,
  scienceExperimentBlurb,
  scienceExperimentTitle,
} from "@/components/science-experiment/science-experiment-panel";
import { GuidedPlaySlotProvider, useGuidedPlayHeaderState } from "@/components/interactive/guided-play-slot";
import { SIGNATURE } from "@/components/math-lesson/design-tokens";
import { FlaskConical, Hand, PanelRightClose, X } from "lucide-react";

export type TutorLabPayload =
  | { kind: "math"; lesson: MathLesson; key: string }
  | { kind: "science"; experiment: ScienceExperiment; key: string };

export function labPayloadFromMessage(opts: {
  messageId: string;
  mathLesson?: MathLesson | null;
  scienceExperiment?: ScienceExperiment | null;
}): TutorLabPayload | null {
  if (opts.mathLesson) {
    return { kind: "math", lesson: opts.mathLesson, key: `math:${opts.messageId}` };
  }
  if (opts.scienceExperiment) {
    return {
      kind: "science",
      experiment: opts.scienceExperiment,
      key: `science:${opts.messageId}`,
    };
  }
  return null;
}

export function tutorLabTitle(lab: TutorLabPayload): string {
  return lab.kind === "math" ? mathLessonTitle(lab.lesson) : scienceExperimentTitle(lab.experiment);
}

export function tutorLabBlurb(lab: TutorLabPayload): string {
  return lab.kind === "math" ? mathLessonBlurb(lab.lesson) : scienceExperimentBlurb(lab.experiment);
}

/** Shared auto-open for AI Tutor + AI Voice (+ Ask AI). Desktop only. */
export function useTutorLabDockState(opts: {
  items: Array<{
    id: string;
    role?: string;
    mathLesson?: MathLesson | null;
    scienceExperiment?: ScienceExperiment | null;
  }>;
  paused?: boolean;
}) {
  const [activeLab, setActiveLab] = useState<TutorLabPayload | null>(null);

  useEffect(() => {
    if (opts.paused) return;
    const desktop =
      typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
    if (!desktop) return;
    for (let i = opts.items.length - 1; i >= 0; i -= 1) {
      const item = opts.items[i];
      if (item.role && item.role !== "assistant") continue;
      const payload = labPayloadFromMessage({
        messageId: item.id,
        mathLesson: item.mathLesson,
        scienceExperiment: item.scienceExperiment,
      });
      if (payload) {
        setActiveLab(payload);
        return;
      }
      // Latest assistant has no lab — clear a stale dock from a prior turn.
      if (item.role === "assistant") {
        setActiveLab(null);
        return;
      }
    }
  }, [opts.items, opts.paused]);

  return { activeLab, setActiveLab };
}

/** In-bubble cue — lab itself lives in the side dock. */
export function TutorLabChatCue({
  lab,
  onShow,
  visibleInDock,
}: {
  lab: TutorLabPayload;
  onShow: () => void;
  visibleInDock?: boolean;
}) {
  const Icon = lab.kind === "math" ? Hand : FlaskConical;
  const title = tutorLabTitle(lab);
  return (
    <button
      type="button"
      onClick={onShow}
      aria-label={visibleInDock ? `Focus lab: ${title}` : `Open lab: ${title}`}
      className={cn(
        "mt-3.5 flex w-full items-center gap-2.5 border-t border-primary/15 pt-3.5 text-left transition-colors",
        "text-base leading-snug text-foreground/90 hover:text-foreground",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1 rounded-sm",
      )}
      data-testid="tutor-lab-chat-cue"
    >
      <Icon className="h-5 w-5 shrink-0 text-primary/80" aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        <span className="text-muted-foreground">Interactive lab · </span>
        <span className="font-semibold">{title}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold text-primary">
        {visibleInDock ? "Viewing" : "Open"}
      </span>
    </button>
  );
}

function TutorLabDockBody({
  lab,
  onClose,
  className,
  mobileFullscreen,
}: {
  lab: TutorLabPayload;
  onClose: () => void;
  className?: string;
  mobileFullscreen?: boolean;
}) {
  const title = tutorLabTitle(lab);
  const blurb = tutorLabBlurb(lab);
  const accent = lab.kind === "math" ? SIGNATURE.blue : SIGNATURE.green;
  const { headerControl, setHeaderControl } = useGuidedPlayHeaderState();

  return (
    <aside
      className={cn(
        "flex min-h-0 min-w-0 flex-col overflow-hidden border-border bg-[#fafafa]",
        mobileFullscreen
          ? // Above bottom nav (also z-40) so Play / canvas aren't fighting the tab bar.
            "fixed inset-0 z-50 w-full border-0 max-lg:max-w-none lg:static lg:z-auto lg:w-[min(100%,26rem)] lg:shrink-0 lg:border-l xl:w-[30rem]"
          : "w-full border-t lg:w-[min(100%,26rem)] lg:shrink-0 lg:border-l lg:border-t-0 xl:w-[30rem]",
        className,
      )}
      data-testid="tutor-lab-dock"
      aria-label={`Interactive lab: ${title}`}
    >
      <div className="flex shrink-0 items-start gap-2 border-b bg-white px-3 py-2 sm:px-3.5">
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: accent }}>
            Interactive lab
          </p>
          {/* The dock is always a light panel: theme colours (near-white in dark mode) vanished on bg-white. */}
          <h2 className="text-sm font-semibold leading-snug text-slate-900">{title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">{blurb}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
          {headerControl}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            onClick={onClose}
            aria-label="Close interactive lab"
          >
            <span className="lg:hidden">
              <X className="h-4 w-4" />
            </span>
            <span className="hidden lg:inline">
              <PanelRightClose className="h-4 w-4" />
            </span>
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 py-2.5 sm:px-3.5 sm:py-3 [&_canvas]:max-w-full [&_svg]:max-w-full">
        <GuidedPlaySlotProvider onHeaderControl={setHeaderControl}>
          <PanelErrorBoundary label="TutorLabDock">
            <div className="min-w-0 max-w-full overflow-x-hidden">
              {lab.kind === "math" ? (
                <MathLessonWorkspace lesson={lab.lesson} docked />
              ) : (
                <ScienceExperimentWorkspace experiment={lab.experiment} docked />
              )}
            </div>
          </PanelErrorBoundary>
        </GuidedPlaySlotProvider>
      </div>
    </aside>
  );
}

/** Side workspace: scrolls independently so chat never has to host the tall lab. */
export function TutorLabDock({
  lab,
  onClose,
  className,
  mobileFullscreen = false,
}: {
  lab: TutorLabPayload;
  onClose: () => void;
  className?: string;
  /** On small screens the dock covers the chat until closed. */
  mobileFullscreen?: boolean;
}) {
  return (
    <TutorLabDockBody
      key={lab.key}
      lab={lab}
      onClose={onClose}
      className={className}
      mobileFullscreen={mobileFullscreen}
    />
  );
}
