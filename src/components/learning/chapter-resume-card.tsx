import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ListChecks, MapPin, RotateCcw, SkipBack, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { chapterTopicsKey, getChapterTopics, topicPointerLabel } from "@/api/learning";
import { pointerPrompt, topicPickPrompt } from "@/components/learning/chapter-topics-popover";
import { cleanDisplayText, cn } from "@/lib/utils";

interface Props {
  chapterId: number;
  /** Send a message to the tutor right away. */
  onSend: (text: string) => void;
  /** Open the topic checklist (to pick a topic to revise or jump to). */
  onOpenTopics: () => void;
  onDismiss: () => void;
  className?: string;
}

function whenLabel(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "earlier today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/**
 * Shown when a student opens a chapter: how far they got, where they stopped, and
 * Continue / Revise / Start over buttons.
 */
export function ChapterResumeCard({ chapterId, onSend, onOpenTopics, onDismiss, className }: Props) {
  const { data } = useQuery({
    queryKey: chapterTopicsKey(chapterId),
    queryFn: () => getChapterTopics(chapterId),
    staleTime: 15_000,
  });
  if (!data || data.topics_total === 0) return null;

  const first = data.topics[0];
  const completed = data.status === "completed";
  const started = Boolean(data.current) || data.topics_covered > 0;
  const when = whenLabel(data.last_studied_at);

  let title: string;
  if (completed) title = "You've finished this chapter";
  else if (started) title = "Welcome back! Pick up where you left off";
  else title = "Let's start this chapter";

  return (
    <div
      className={cn(
        "relative rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm shadow-sm",
        className,
      )}
      role="region"
      aria-label="Chapter progress"
    >
      <button
        type="button"
        className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:bg-muted"
        onClick={onDismiss}
        aria-label="Hide"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <p className="pr-6 font-semibold">{title}</p>
      <div className="mt-2 flex items-center gap-2">
        <Progress value={data.progress_pct} className="h-1.5 flex-1" />
        <span className="text-xs tabular-nums text-muted-foreground">{data.progress_pct}%</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {data.topics_covered} of {data.topics_total} topics mastered · {data.topics_left} left
        <span className="text-muted-foreground/80"> · chapter {data.progress_pct}%</span>
      </p>
      {data.current ? (
        <p className="mt-2 flex items-start gap-1 text-xs">
          <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
          <span>
            Last time{when ? ` (${when})` : ""}:{" "}
            <span className="font-medium">{cleanDisplayText(topicPointerLabel(data.current))}</span>
          </span>
        </p>
      ) : null}
      {data.next && !completed ? (
        <p className="mt-1 flex items-start gap-1 text-xs">
          <ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
          <span>
            {started ? "Next" : "First"}: <span className="font-medium">{cleanDisplayText(topicPointerLabel(data.next))}</span>
          </span>
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {data.next && !completed ? (
          <Button type="button" size="sm" className="h-8 gap-1" onClick={() => onSend(pointerPrompt(data.next!))}>
            {started ? "Continue" : "Start"}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        ) : null}
        {data.current ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1"
            onClick={() => onSend(topicPickPrompt(data.current!.subtopic || data.current!.topic, "revise"))}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Revise last topic
          </Button>
        ) : null}
        {started && first ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1"
            onClick={() => onSend(topicPickPrompt(first.subtopics[0]?.title || first.title, first.done ? "revise" : "learn"))}
          >
            <SkipBack className="h-3.5 w-3.5" />
            Start from the beginning
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="ghost" className="h-8 gap-1" onClick={onOpenTopics}>
          <ListChecks className="h-3.5 w-3.5" />
          {completed ? "Pick a topic to revise" : "All topics"}
        </Button>
      </div>
    </div>
  );
}

/** One line under the chapter title: the topic / part the student is on now. */
export function CurrentTopicLine({
  chapterId,
  className,
  /** When a topic lesson is live, prefer this over the resume API pointer. */
  activeTopicTitle,
}: {
  chapterId: number;
  className?: string;
  activeTopicTitle?: string | null;
}) {
  const { data } = useQuery({
    queryKey: chapterTopicsKey(chapterId),
    queryFn: () => getChapterTopics(chapterId),
    staleTime: 15_000,
  });
  const live = (activeTopicTitle || "").trim();
  const label = live
    ? cleanDisplayText(live)
    : data?.current
      ? cleanDisplayText(topicPointerLabel(data.current))
      : "";
  if (!label) return null;
  return (
    <p className={cn("flex min-w-0 items-center gap-1 text-xs text-muted-foreground", className)}>
      <MapPin className="h-3 w-3 shrink-0 text-primary" />
      <span className="truncate">Now: {label}</span>
    </p>
  );
}
