import { useState, type ReactNode } from "react";
import { BadgeCheck, ThumbsDown, ThumbsUp } from "lucide-react";
import { sendAnswerFeedback } from "@/api/learning";

type Props = {
  /** Every equation in the answer was checked, or the maths was solved exactly. */
  checked?: boolean;
  rating?: "up" | "down";
  question: string;
  answer: string;
  previousAnswer?: string;
  subject?: string;
  classLevel?: string;
  chapter?: string;
  /** Saves the rating with the message so a reopened chat keeps it. */
  onRated?: (rating: "up" | "down") => void;
  /** Buttons shown on the left of the same row (read aloud, explain, …). */
  leading?: ReactNode;
};

/** "Checked ✓" badge and thumbs up / down under a tutor answer (Phase 6, items 27–28). */
export function AnswerFooter({
  checked,
  rating,
  question,
  answer,
  previousAnswer,
  subject,
  classLevel,
  chapter,
  onRated,
  leading,
}: Props) {
  const [given, setGiven] = useState<"up" | "down" | undefined>(rating);

  const rate = (value: "up" | "down") => {
    if (given === value) return;
    setGiven(value);
    onRated?.(value);
    void sendAnswerFeedback({
      rating: value,
      question,
      answer,
      previous_answer: previousAnswer,
      subject_name: subject,
      class_level: classLevel,
      chapter,
      channel: "chat",
    }).catch(() => {
      /* feedback is best-effort; the student's answer view must not break */
    });
  };

  const btn =
    "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="answer-footer">
      {leading}
      {checked ? (
        <span
          className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
          title="Every calculation in this answer was checked"
          data-testid="answer-checked"
        >
          <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
          Checked
        </span>
      ) : null}
      <div className="ml-auto flex items-center gap-0.5">
        {given ? (
          <span className="mr-1 text-xs text-muted-foreground" role="status">
            {given === "up" ? "Thanks!" : "Thanks — we'll review this answer."}
          </span>
        ) : null}
        <button
          type="button"
          className={`${btn} ${given === "up" ? "text-emerald-600" : ""}`}
          aria-label="Good answer"
          aria-pressed={given === "up"}
          onClick={() => rate("up")}
          data-testid="answer-thumbs-up"
        >
          <ThumbsUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={`${btn} ${given === "down" ? "text-rose-600" : ""}`}
          aria-label="Answer is wrong or unclear"
          aria-pressed={given === "down"}
          onClick={() => rate("down")}
          data-testid="answer-thumbs-down"
        >
          <ThumbsDown className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
