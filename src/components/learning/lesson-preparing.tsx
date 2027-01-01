import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LessonBuild } from "@/types/voice";

/** 580 -> "9:40" */
export function countdown(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const bare = (title: string) => title.replace(/[?.!]+$/, "");

/**
 * The lesson the student picked is still being made: real progress while it is built, a countdown
 * while the AI is busy, and what they can do meanwhile. The voice server starts it by itself.
 */
export function LessonPreparing({
  build,
  disabled,
  onSay,
  taughtMeanwhile,
}: {
  build: LessonBuild;
  /** Typed chat: it already teaches the topic, and the student opens the lesson. Voice starts it by itself. */
  taughtMeanwhile?: boolean;
  disabled?: boolean;
  onSay?: (text: string) => void;
}) {
  // Counts down between server events; restarts with each new event.
  const [left, setLeft] = useState(build.retryInSec ?? 0);
  useEffect(() => {
    if (build.status !== "waiting") return;
    const end = Date.now() + (build.retryInSec ?? 0) * 1000;
    const tick = () => setLeft(Math.max(0, (end - Date.now()) / 1000));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [build]);

  const n = build.topicIndex + 1;
  const others = build.readyTopics.filter((t) => t.topicIndex !== build.topicIndex).slice(0, 3);
  const heading = {
    building: `Preparing topic ${n}`,
    waiting: `Topic ${n} is waiting for the AI`,
    failed: `Topic ${n} couldn't be prepared`,
    ready: `Topic ${n} is ready`,
  }[build.status];
  const Icon = { building: Loader2, waiting: Clock, failed: RotateCcw, ready: CheckCircle2 }[build.status];

  const accent = build.status === "ready" ? "text-emerald-600 dark:text-emerald-400" : "text-indigo-600 dark:text-indigo-300";
  const note = {
    building: taughtMeanwhile ? "The full lesson is on its way. Keep chatting with me." : "It starts by itself. Ask me anything while you wait.",
    waiting: "The AI helper is busy. I'll try again when the timer ends.",
    failed: "Something went wrong while making this lesson.",
    ready: "Your lesson is saved. Start it whenever you like.",
  }[build.status];

  return (
    <div
      className="w-full max-w-[34rem] rounded-2xl border border-border bg-card px-4 py-3.5 shadow-sm"
      data-testid="lesson-preparing"
    >
      <div className="flex items-center gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 dark:bg-indigo-950/60 ${accent}`}>
          <Icon aria-hidden className={`h-[18px] w-[18px] ${build.status === "building" ? "animate-spin motion-reduce:animate-none" : ""}`} />
        </span>
        <div className="min-w-0 flex-1">
          {/* Only the heading is announced; the ticking numbers would flood a screen reader. */}
          <p className="text-sm font-semibold leading-snug text-foreground" role="status">
            {heading}
          </p>
          <p className="truncate text-xs text-muted-foreground" title={bare(build.topicTitle)}>
            {bare(build.topicTitle)}
          </p>
        </div>
        {build.status === "building" || build.status === "waiting" ? (
          <span className={`shrink-0 text-lg font-semibold tabular-nums ${accent}`}>
            {build.status === "building" ? `${build.percent}%` : countdown(left)}
          </span>
        ) : null}
      </div>

      {build.status === "building" ? (
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-900/60"
          role="progressbar"
          aria-label={heading}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={build.percent}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-[width] duration-700"
            style={{ width: `${Math.max(3, build.percent)}%` }}
          />
        </div>
      ) : null}
      <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
        {build.status === "building" && build.stage ? (
          <span className="font-medium text-foreground">{build.stage}… </span>
        ) : null}
        {note}
      </p>

      {onSay && (build.status === "failed" || build.status === "ready" || others.length) ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          {build.status === "failed" || build.status === "ready" ? (
            <Button type="button" size="sm" className="h-8 rounded-full px-4 text-xs" disabled={disabled} onClick={() => onSay(`Start topic ${n}`)}>
              {build.status === "failed" ? "Try again" : `Start topic ${n}`}
            </Button>
          ) : null}
          {others.length ? <span className="text-xs text-muted-foreground">Ready now</span> : null}
          {others.map((t) => (
            <Button
              key={t.topicIndex}
              type="button"
              size="sm"
              variant="outline"
              className="h-auto min-h-8 whitespace-normal rounded-full px-3 py-1 text-left text-xs"
              disabled={disabled}
              onClick={() => onSay(`Start topic ${t.topicIndex + 1}`)}
            >
              Topic {t.topicIndex + 1}: {bare(t.topicTitle)}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
