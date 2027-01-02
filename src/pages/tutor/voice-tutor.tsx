import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import {
  chapterTopicsKey,
  completeLearningChapter,
  getChapterTopics,
  getTutorChapterChat,
  saveTutorChapterChat,
} from "@/api/learning";
import { LEARNING_OVERVIEW_KEY } from "@/hooks/use-learning-overview";
import { toast } from "@/hooks/use-toast";
import type { VoiceConversationTurn } from "@/types/voice";
import { useLocation } from "wouter";
import { ArrowLeft, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VoiceTutor } from "@/components/voice/VoiceTutor";
import { useLessonPlace } from "@/lib/lesson-place";
import { useVoiceTutor } from "@/hooks/voice/useVoiceTutor";
import { useAuthStore } from "@/lib/auth-store";
import { chapterSelectionPath } from "@/lib/tutor-chapter-nav";
import { useStudySession } from "@/hooks/use-study-session";
import { ChapterTopicsPopover, topicPickPrompt } from "@/components/learning/chapter-topics-popover";
import { ReplyModeToggle } from "@/components/learning/reply-mode-toggle";
import type { TutorReplyMode } from "@/lib/text-lesson";
import { CurrentTopicLine } from "@/components/learning/chapter-resume-card";

export default function VoiceTutorPage() {
  const [, setLocation] = useLocation();
  const { token, user } = useAuthStore();
  const [callSeconds, setCallSeconds] = useState(0);
  const callStartRef = useRef<number | null>(null);

  const scope = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const board = params.get("board");
    const classLevel = params.get("class");
    const subject = params.get("subject");
    const chaptersRaw = params.get("chapters");
    if (!board || !classLevel || !subject || !chaptersRaw) return null;
    return {
      board,
      classLevel,
      subject,
      subjectId: params.get("subjectId"),
      chapterIds: chaptersRaw.split(",").filter(Boolean),
      chapterNames: (params.get("chapterNames") || "").split("||").filter(Boolean),
    };
  }, []);

  const greet = new URLSearchParams(window.location.search).get("greet") === "1";
  const fromParam = useMemo(() => new URLSearchParams(window.location.search).get("from"), []);
  const primaryChapterId = scope?.chapterIds[0] ? Number(scope.chapterIds[0]) : null;
  const queryClient = useQueryClient();

  // Voice picks up where the text chat for this chapter left off.
  const [priorTurns, setPriorTurns] = useState<VoiceConversationTurn[] | undefined>(undefined);
  useEffect(() => {
    if (primaryChapterId == null || Number.isNaN(primaryChapterId)) return;
    let cancelled = false;
    getTutorChapterChat(primaryChapterId)
      .then((data) => {
        if (cancelled) return;
        const turns = (data.messages ?? [])
          .filter((m) => m.content.trim() && !m.extras?.is_error)
          .slice(-10)
          .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
        setPriorTurns(turns.length ? turns : undefined);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [primaryChapterId]);

  /** Normal reply / Topic lesson toggle; each visit starts on Normal reply. */
  const [replyMode, setReplyMode] = useState<TutorReplyMode>("lesson"); // Learning is the default; Revision is one tap away.
  const lessonPlace = useLessonPlace(primaryChapterId);
  const voice = useVoiceTutor({ token: token || "", scope, greet, conversationHistory: priorTurns, replyMode, lessonPlace });

  // Keep the spoken conversation: saved as its own thread in this chapter's chat history.
  // Saved after every answer, into the same thread, so a closed tab loses nothing.
  const savedTranscriptRef = useRef("");
  const callRef = useRef({ id: "", times: new Map<string, string>() });
  const transcriptRef = useRef(voice.transcript);
  transcriptRef.current = voice.transcript;
  // After each finished answer, refresh the checklist / "Now:" line (progress is saved in the
  // background, so wait a moment).
  const answeredCount = voice.transcript.filter((l) => l.role === "assistant" && !l.pending).length;
  useEffect(() => {
    if (primaryChapterId == null || Number.isNaN(primaryChapterId) || answeredCount === 0) return;
    const t = window.setTimeout(
      () => void queryClient.invalidateQueries({ queryKey: chapterTopicsKey(primaryChapterId) }),
      2500,
    );
    return () => window.clearTimeout(t);
  }, [answeredCount, primaryChapterId, queryClient]);
  const saveVoiceTranscript = useCallback(() => {
    if (primaryChapterId == null || Number.isNaN(primaryChapterId) || !scope) return;
    const lines = transcriptRef.current.filter((l) => !l.pending && l.text.trim());
    if (lines.length < 2) return;
    const said = lines.map((l) => l.text).join("\n");
    if (said === savedTranscriptRef.current) return;
    savedTranscriptRef.current = said;
    const call = callRef.current;
    if (!call.id) call.id = `voice-${Date.now()}`;
    const at = (id: string) => {
      if (!call.times.has(id)) call.times.set(id, new Date().toISOString());
      return call.times.get(id)!;
    };
    void saveTutorChapterChat(primaryChapterId, {
      subject_name: scope.subject,
      thread_id: call.id,
      messages: lines.map((l) => ({
        id: `${call.id}-${l.turnId}-${l.role}`,
        role: l.role,
        content: l.text,
        created_at: at(`${l.turnId}-${l.role}`),
        extras: {
          channel: "voice" as const,
          ...(l.images?.length ? { related_images: l.images } : {}),
          ...(l.mathLesson ? { math_lesson: l.mathLesson } : {}),
          ...(l.scienceExperiment ? { science_experiment: l.scienceExperiment } : {}),
        },
      })),
    })
      .then(() => void queryClient.invalidateQueries({ queryKey: LEARNING_OVERVIEW_KEY }))
      .catch(() => {
        savedTranscriptRef.current = "";
      });
  }, [primaryChapterId, scope, queryClient]);

  useEffect(() => {
    if (voice.state === "ENDED") saveVoiceTranscript();
  }, [voice.state, saveVoiceTranscript]);
  useEffect(() => {
    if (!voice.transcript.length) {
      callRef.current = { id: "", times: new Map() }; // a new call is a new chat
      return;
    }
    // The answer's text grows while it is spoken: save when it has been still for a moment.
    const t = window.setTimeout(saveVoiceTranscript, 1500);
    return () => window.clearTimeout(t);
  }, [voice.transcript, saveVoiceTranscript]);
  useEffect(() => () => saveVoiceTranscript(), [saveVoiceTranscript]);

  const [completed, setCompleted] = useState(false);
  const [completing, setCompleting] = useState(false);
  const markComplete = async () => {
    const ids = (scope?.chapterIds ?? []).map(Number).filter((n) => Number.isFinite(n));
    if (!ids.length) return;
    // Topics still left: ask before jumping the chapter to 100%.
    try {
      const topics = await queryClient.fetchQuery({
        queryKey: chapterTopicsKey(ids[0]),
        queryFn: () => getChapterTopics(ids[0]),
        staleTime: 15_000,
      });
      if (topics.topics_left > 0) {
        const left = topics.topics.filter((t) => !t.done).map((t) => `• ${t.title}`);
        const ok = window.confirm(
          `${topics.topics_left} topic${topics.topics_left === 1 ? " is" : "s are"} still left:\n${left
            .slice(0, 8)
            .join("\n")}\n\nMark the chapter complete anyway?`,
        );
        if (!ok) return;
      }
    } catch {
      // Topic list unavailable — mark complete as before.
    }
    setCompleting(true);
    try {
      await Promise.all(ids.map((id) => completeLearningChapter(id)));
      setCompleted(true);
      void queryClient.invalidateQueries({ queryKey: LEARNING_OVERVIEW_KEY });
      void queryClient.invalidateQueries({ queryKey: ["learning", "chapter-topics"] });
    } catch {
      toast({ title: "Couldn't mark this chapter complete", description: "Please try again.", variant: "destructive" });
    } finally {
      setCompleting(false);
    }
  };
  const subjectLabel = scope?.subject || "General";
  const studentName = user?.fullName || "Student";
  const studentInitial = (studentName.split(/\s+/)[0]?.[0] || "S").toUpperCase();
  const isLive =
    voice.state !== "IDLE" && voice.state !== "ENDED" && voice.state !== "ERROR";

  useStudySession({
    enabled: Boolean(scope?.subject),
    subjectName: scope?.subject,
    chapterId: primaryChapterId != null && !Number.isNaN(primaryChapterId) ? primaryChapterId : null,
    chapterName: scope?.chapterNames[0] ?? null,
    mode: "ai_voice",
    agentMode: "free",
  });

  useEffect(() => {
    if (!isLive) {
      callStartRef.current = null;
      setCallSeconds(0);
      return;
    }
    if (!callStartRef.current) callStartRef.current = Date.now();
    const id = window.setInterval(() => {
      if (callStartRef.current) {
        setCallSeconds(Math.floor((Date.now() - callStartRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isLive]);

  const handleBack = () => {
    voice.end();
    saveVoiceTranscript();
    setLocation(
      chapterSelectionPath(scope?.subjectId, fromParam === "my-learning" ? { from: "my-learning" } : undefined),
    );
  };

  return (
    <div className="flex min-h-0 flex-1 h-full w-full flex-col overflow-hidden bg-background">
      <header className="shrink-0 px-3 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-3 border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="flex items-center gap-2 min-w-0">
          {scope && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={handleBack}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          )}
          {/* On phones the strip below names the chapter: the subject here only overlapped the controls. */}
          <div className="hidden sm:flex items-center gap-2 text-sm font-semibold text-foreground min-w-[5rem]">
            <BookOpen className="h-4 w-4 text-primary shrink-0" />
            <span className="truncate">{subjectLabel} Tutor</span>
          </div>
          {primaryChapterId != null && !Number.isNaN(primaryChapterId) ? (
            <CurrentTopicLine
              chapterId={primaryChapterId}
              // Below xl the header has no room: it squeezed the subject to "M" (live test 2026-12-21).
              className="hidden max-w-[16rem] xl:flex"
              activeTopicTitle={voice.lessonCard?.topicTitle}
            />
          ) : null}
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
            <span className="text-border">·</span>
            {isLive ? (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium shrink-0">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            ) : voice.state === "CONNECTING" ? (
              <span className="text-amber-600 dark:text-amber-400 shrink-0">Connecting…</span>
            ) : (
              <span className="shrink-0">Ready</span>
            )}
            {scope && scope.chapterNames.length > 0 && (
              <>
                <span className="hidden text-border xl:inline">·</span>
                <span className="hidden truncate xl:inline">{scope.chapterNames[0]}</span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {isLive && (
            <Badge
              variant="outline"
              className="hidden sm:inline-flex font-mono text-xs tabular-nums border-border text-foreground bg-muted/50 px-2.5 py-0.5"
            >
              {String(Math.floor(callSeconds / 60)).padStart(2, "0")}:
              {String(callSeconds % 60).padStart(2, "0")}
            </Badge>
          )}
          <span className="text-xs text-muted-foreground hidden xl:inline">
            {isLive ? "Connected" : voice.state === "CONNECTING" ? "Connecting…" : "Ready"}
          </span>
          {scope && primaryChapterId != null && !Number.isNaN(primaryChapterId) ? (
            <ChapterTopicsPopover
              chapterId={primaryChapterId}
              // During a call, tapping a topic asks the tutor about it (learn, or revise if done).
              onPickTopic={isLive ? (title, mode) => void voice.sendText(topicPickPrompt(title, mode)) : undefined}
            />
          ) : null}
          {scope ? <ReplyModeToggle value={replyMode} onChange={setReplyMode} /> : null}
          {scope && primaryChapterId != null ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
              disabled={completed || completing}
              onClick={() => void markComplete()}
              data-testid="button-voice-mark-complete"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span className="hidden sm:inline">
                {completed ? "Completed" : completing ? "Saving…" : "Mark complete"}
              </span>
            </Button>
          ) : null}
        </div>
      </header>

      {scope && scope.chapterNames.length > 0 && (
        <div className="sm:hidden shrink-0 flex items-center gap-2 px-3 py-1 border-b border-border text-[11px] text-muted-foreground bg-muted/30">
          <span className="min-w-0 flex-1 truncate">
            {isLive ? (
              <span className="text-emerald-600 dark:text-emerald-400">Live · </span>
            ) : voice.state === "CONNECTING" ? (
              <span className="text-amber-600 dark:text-amber-400">Connecting · </span>
            ) : null}
            {scope.chapterNames[0]}
          </span>
          {isLive ? (
            <span className="shrink-0 font-mono tabular-nums text-foreground">
              {String(Math.floor(callSeconds / 60)).padStart(2, "0")}:{String(callSeconds % 60).padStart(2, "0")}
            </span>
          ) : null}
        </div>
      )}

      {voice.poorNetwork && scope ? (
        <div
          className="flex flex-wrap items-center justify-center gap-2 border-b bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          role="status"
          data-testid="voice-poor-network"
        >
          <span>Your connection looks weak for a voice call.</span>
          <Button
            size="sm"
            variant="outline"
            data-testid="button-switch-to-text"
            onClick={() => {
              void voice.end();
              const params = new URLSearchParams(window.location.search);
              params.delete("greet");
              setLocation(`/ai-tutor?${params.toString()}`);
            }}
          >
            Continue in text chat
          </Button>
        </div>
      ) : null}
      <main className="flex-1 min-h-0 overflow-hidden w-full">
        <VoiceTutor
          subject={subjectLabel}
          state={voice.state}
          error={voice.error || (scope ? "" : "Pick a class and subject in Learning Studio first.")}
          hint={voice.hint}
          transcript={voice.transcript}
          lessonCard={voice.lessonCard}
          lessonBuild={voice.lessonBuild}
          accessToken={token}
          muted={voice.muted}
          level={voice.level}
          callSeconds={callSeconds}
          studentName={studentName}
          studentInitial={studentInitial}
          onStart={() => void voice.start()}
          onMute={() => voice.setMuted((m) => !m)}
          onInterrupt={voice.interrupt}
          onEnd={voice.end}
          onSendText={voice.sendText}
          micless={voice.micless}
        />
      </main>
    </div>
  );
}
