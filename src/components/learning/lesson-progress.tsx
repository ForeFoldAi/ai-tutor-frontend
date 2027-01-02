import { BookOpenCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LessonCard } from "@/types/voice";

/** Commands the tutor understands in lesson mode, as one-tap buttons. */
export const LESSON_ACTIONS: { label: string; say: string; phases: LessonCard["phase"][] }[] = [
  { label: "Next step", say: "next step", phases: ["ready"] },
  { label: "More examples", say: "give me more examples", phases: ["ready"] },
  { label: "Hint", say: "give me a hint", phases: ["check"] },
  { label: "Example", say: "give me an example", phases: ["check"] },
  { label: "Explain again", say: "explain it again", phases: ["check", "ready", "explain_back", "exam"] },
  { label: "List steps", say: "list steps", phases: ["hook", "check", "ready", "explain_back", "exam"] },
  { label: "Skip", say: "skip this", phases: ["hook", "check", "explain_back", "exam"] },
  { label: "Pause lesson", say: "stop the lesson", phases: ["hook", "check", "ready", "explain_back", "exam"] },
  { label: "Next topic", say: "next topic", phases: ["done"] },
  { label: "Exam practice", say: "show me the test answers", phases: ["done"] },
];

export function lessonPercent(card: LessonCard): number {
  if (card.phase === "done") return 100;
  if (card.phase === "hook") return 0;
  if (card.phase === "explain_back" || card.phase === "exam") return 92;
  if (card.phase === "ready") return Math.round((card.step / Math.max(1, card.totalSteps)) * 90);
  return Math.round(((card.step - 1) / Math.max(1, card.totalSteps)) * 90);
}

export function lessonStage(card: LessonCard): string {
  if (card.sideQuestion) return "Side question";
  switch (card.phase) {
    case "hook":
      return "Getting started";
    case "check":
      return `Step ${card.step} of ${card.totalSteps}`;
    case "ready":
      return `Step ${card.step} of ${card.totalSteps} done`;
    case "explain_back":
      return "Explain it back";
    case "exam":
      return "Test practice";
    default:
      return "Topic complete";
  }
}

/** Hard words for this step — sits inside the tutor bubble, not duplicated under it. */
export function LessonGlossary({
  terms,
  className,
}: {
  terms: { term: string; meaning: string }[];
  className?: string;
}) {
  const shown = terms.filter((t) => t.term?.trim()).slice(0, 4);
  if (!shown.length) return null;
  return (
    <div
      className={cn(
        "mt-3 rounded-xl border border-primary/15 bg-background/60 px-3 py-2.5 dark:bg-background/40",
        className,
      )}
      data-testid="lesson-glossary"
    >
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Words this step
      </p>
      <dl className="space-y-1.5">
        {shown.map((t) => (
          <div key={t.term} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs leading-snug">
            <dt className="font-semibold text-foreground">{t.term}</dt>
            <dd className="text-muted-foreground">{t.meaning}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Lesson progress under a tutor message: topic/step + score.
 * Roadmap stays in the intro message only (no duplicate list here).
 * Glossary renders inside the message bubble via LessonGlossary.
 */
export function LessonProgress({
  card,
  showActions,
  disabled,
  onSay,
}: {
  card: LessonCard;
  showActions: boolean;
  disabled?: boolean;
  onSay: (text: string) => void;
}) {
  const actions = showActions && !card.sideQuestion ? LESSON_ACTIONS.filter((a) => a.phases.includes(card.phase)) : [];
  return (
    <div className="mt-2 w-full space-y-2" data-testid="lesson-progress">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <BookOpenCheck className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-300" />
        <span className="font-medium text-indigo-700 dark:text-indigo-300">
          Topic {card.topicIndex + 1} of {card.totalTopics}
        </span>
        <span aria-hidden>·</span>
        {card.part ? (
          <>
            <span className="truncate" title={card.part.title}>
              Part {card.part.n} of {card.part.total}: {card.part.title}
            </span>
            <span aria-hidden>·</span>
          </>
        ) : null}
        <span>{lessonStage(card)}</span>
        {card.score && card.score.asked > 0 ? (
          <>
            <span aria-hidden>·</span>
            <span>
              {card.score.correct} / {card.score.asked} right
            </span>
          </>
        ) : null}
        <div className="ml-1 h-1.5 min-w-[60px] flex-1 overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-900/60">
          <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${lessonPercent(card)}%` }} />
        </div>
      </div>
      {actions.length ? (
        <div className="flex flex-wrap gap-1.5">
          {actions.map((a) => (
            <Button
              key={a.label}
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              className={cn(
                "h-7 shrink-0 whitespace-nowrap rounded-full px-3 text-xs",
                (a.label === "Next topic" || a.label === "Next step") && "border-indigo-400 text-indigo-700 dark:text-indigo-300",
              )}
              onClick={() => onSay(a.say)}
            >
              {a.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
