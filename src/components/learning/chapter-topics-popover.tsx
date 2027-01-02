import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Circle, CircleDashed, ListChecks, MapPin, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import {
  chapterTopicsKey,
  getChapterTopics,
  topicPointerLabel,
  type ChapterTopicApi,
  type TopicPointerApi,
} from "@/api/learning";
import { cleanDisplayText, cn } from "@/lib/utils";

/** "learn": a topic not finished yet. "revise": go over a finished topic again. */
export type TopicPickMode = "learn" | "revise";

/** Chat text for picking a topic in the checklist or the resume card. */
export function topicPickPrompt(title: string, mode: TopicPickMode): string {
  const t = cleanDisplayText(title);
  return mode === "revise" ? `Revise ${t} — give me a quick recap` : `Explain ${t}`;
}

/** Chat text for "continue": the next part, or the next topic. */
export function pointerPrompt(p: TopicPointerApi): string {
  return topicPickPrompt(p.subtopic || p.topic, "learn");
}

interface Props {
  chapterId: number;
  /** Ask the tutor about a topic. */
  onPickTopic?: (title: string, mode: TopicPickMode) => void;
  /** Optional controlled open state (the resume card's "Revise a topic" opens it). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function TopicIcon({ topic }: { topic: ChapterTopicApi }) {
  if (topic.done) return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />;
  if (topic.progress_pct > 0) return <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />;
  return <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />;
}

function HereBadge() {
  return (
    <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-medium text-primary">
      <MapPin className="h-2.5 w-2.5" />
      You are here
    </span>
  );
}

function ReviseHint() {
  return (
    <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
      <RotateCcw className="h-2.5 w-2.5" />
      Revise
    </span>
  );
}

/** Header button "Topics 2/5" that opens the chapter's topic checklist. */
export function ChapterTopicsPopover({ chapterId, onPickTopic, open, onOpenChange }: Props) {
  const { data, isLoading } = useQuery({
    queryKey: chapterTopicsKey(chapterId),
    queryFn: () => getChapterTopics(chapterId),
    staleTime: 15_000,
  });

  if (!isLoading && (!data || data.topics_total === 0)) return null;

  const pick = (title: string, mode: TopicPickMode) => {
    onPickTopic?.(title, mode);
    onOpenChange?.(false);
  };
  const label = data ? `${data.topics_covered}/${data.topics_total}` : "…";
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5"
          aria-label={
            data
              ? `Topics mastered: ${data.topics_covered} of ${data.topics_total}, ${data.topics_left} left`
              : "Chapter topics"
          }
          title={
            data
              ? `Topics mastered ${data.topics_covered}/${data.topics_total} (chapter progress ${data.progress_pct}%)`
              : undefined
          }
        >
          <ListChecks className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Mastered</span>
          <span className="tabular-nums">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        {data ? (
          <div className="flex max-h-[70vh] flex-col">
            <div className="border-b p-3">
              <p className="text-sm font-semibold">
                {data.topics_left === 0
                  ? "All topics mastered"
                  : `${data.topics_covered} of ${data.topics_total} topics mastered · ${data.topics_left} left`}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Chapter progress {data.progress_pct}% (separate from topics mastered)
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Progress value={data.progress_pct} className="h-1.5 flex-1" />
                <span className="text-xs tabular-nums text-muted-foreground">{data.progress_pct}%</span>
              </div>
              {data.current ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Last studied: <span className="text-foreground">{cleanDisplayText(topicPointerLabel(data.current))}</span>
                </p>
              ) : null}
              {data.next && onPickTopic ? (
                <Button
                  type="button"
                  size="sm"
                  className="mt-2 h-auto w-full justify-between gap-2 whitespace-normal py-1.5 text-left text-xs"
                  onClick={() => pick(data.next!.subtopic || data.next!.topic, "learn")}
                >
                  <span>
                    {data.current ? "Continue: " : "Start: "}
                    {cleanDisplayText(topicPointerLabel(data.next))}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </Button>
              ) : null}
              <p className="mt-2 text-xs text-muted-foreground">
                A topic is done when you have learned each of its parts with the tutor. Tap any topic to
                learn it, or a finished one to revise it.
                {data.self_marked ? " You marked this chapter complete before finishing every topic." : ""}
              </p>
            </div>
            <ol className="flex-1 space-y-2 overflow-y-auto p-3">
              {data.topics.map((t) => {
                const hereOnTopic = t.current && !t.subtopics.some((s) => s.current);
                return (
                  <li key={t.key}>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full items-start gap-2 rounded-md px-1 py-0.5 text-left text-sm hover:bg-muted",
                        t.done && "text-muted-foreground",
                        hereOnTopic && "bg-primary/5 ring-1 ring-primary/30",
                      )}
                      onClick={() => pick(t.title, t.done ? "revise" : "learn")}
                      disabled={!onPickTopic}
                    >
                      <TopicIcon topic={t} />
                      <span className="min-w-0 flex-1">
                        {t.section_number ? `${t.section_number} ` : ""}
                        {cleanDisplayText(t.title)}
                        {!t.done && t.progress_pct > 0 ? (
                          <span className="ml-1 text-xs text-amber-600">({t.progress_pct}%)</span>
                        ) : null}
                        {hereOnTopic ? <HereBadge /> : t.done ? <ReviseHint /> : null}
                      </span>
                    </button>
                    {t.subtopics.length > 0 ? (
                      <ul className="ml-7 mt-1 space-y-0.5">
                        {t.subtopics.map((s) => (
                          <li key={s.key}>
                            <button
                              type="button"
                              className={cn(
                                "flex w-full items-start gap-1.5 rounded px-1 text-left text-xs text-muted-foreground hover:bg-muted",
                                s.current && "bg-primary/5 text-foreground ring-1 ring-primary/30",
                              )}
                              onClick={() => pick(s.title, s.done && !s.needs_practice ? "revise" : "learn")}
                              disabled={!onPickTopic}
                            >
                              {s.done ? (
                                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                              ) : (
                                <Circle className="mt-0.5 h-3 w-3 shrink-0" />
                              )}
                              <span>
                                {cleanDisplayText(s.title)}
                                {s.needs_practice ? (
                                  <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                                    Needs practice
                                  </span>
                                ) : null}
                                {s.current ? <HereBadge /> : s.done && !s.needs_practice ? <ReviseHint /> : null}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
          <p className="p-3 text-sm text-muted-foreground">Loading topics…</p>
        )}
      </PopoverContent>
    </Popover>
  );
}
