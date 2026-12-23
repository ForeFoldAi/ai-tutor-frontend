import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { spokenMathForDisplay } from "@/lib/spoken-math-display";
import { spokenListForDisplay } from "@/lib/spoken-list-display";
import { lessonStepForDisplay } from "@/lib/lesson-step-display";
import { Bot, Mic, MicOff, PhoneOff, Send, Square, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { TutorMessageProse } from "@/lib/render-tutor-text";
import { TextbookImageGallery } from "@/components/assistant-message-content";
import {
  labPayloadFromMessage,
  TutorLabChatCue,
  TutorLabDock,
  type TutorLabPayload,
} from "@/components/tutor-lab-dock";
import {
  ImageAttachControl,
  ensureUploadedImageIds,
  useTutorImageAttach,
} from "@/components/image-attach-control";
import type { LessonBuild, LessonCard as LessonCardData, TranscriptLine, VoiceState } from "@/types/voice";
import { AiWaveform } from "./ai-waveform";
import { VoiceButton } from "./VoiceButton";
import { LessonGlossary, LessonProgress } from "@/components/learning/lesson-progress";
import { LessonPreparing } from "@/components/learning/lesson-preparing";

const START_LABEL: Record<VoiceState, string> = {
  IDLE: "Start Talking",
  CONNECTING: "Connecting...",
  LISTENING: "Listening...",
  PROCESSING: "Hearing you...",
  THINKING: "Thinking...",
  SPEAKING: "AI is speaking...",
  INTERRUPTED: "Listening...",
  ERROR: "Try again",
  ENDED: "Start Talking",
};

function formatTranscriptTime(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

function voiceStateHint(state: VoiceState, hint: string, subject: string): string {
  if (hint.trim()) return hint;
  switch (state) {
    case "SPEAKING":
      return `Speaking about ${subject}`;
    case "THINKING":
      return "Thinking about what you said…";
    case "LISTENING":
    case "INTERRUPTED":
      return `Listening · ${subject}`;
    case "PROCESSING":
      return "Hearing you…";
    case "CONNECTING":
      return "Connecting to your tutor…";
    case "ERROR":
      return "Connection lost — tap Start Talking to retry";
    default:
      return "Ready when you are";
  }
}

function MessageBubble({
  line,
  timeSec,
  accessToken,
  activeLabKey,
  onOpenLab,
  glossaryTerms,
}: {
  line: TranscriptLine;
  timeSec: number;
  accessToken?: string | null;
  activeLabKey?: string | null;
  onOpenLab?: (lab: TutorLabPayload) => void;
  glossaryTerms?: { term: string; meaning: string }[];
}) {
  const isUser = line.role === "user";
  const images = line.images ?? [];
  const lab =
    !isUser && line.text
      ? labPayloadFromMessage({
          messageId: `${line.turnId}`,
          mathLesson: line.mathLesson,
          scienceExperiment: line.scienceExperiment,
        })
      : null;
  return (
    <div className={cn("flex gap-2.5 items-end min-w-0", isUser ? "flex-row-reverse" : "flex-row")}>
      <div
        className={cn(
          "h-8 w-8 rounded-full flex items-center justify-center shrink-0 mb-0.5",
          isUser ? "bg-primary/80" : "bg-gradient-to-br from-indigo-500 to-violet-600",
        )}
      >
        {isUser ? (
          <User className="h-4 w-4 text-primary-foreground" />
        ) : (
          <Bot className="h-4 w-4 text-white" />
        )}
      </div>
      <div className={cn("min-w-0 flex flex-col gap-1", isUser ? "items-end max-w-[92%]" : "items-start max-w-[96%]")}>
        <div className={cn("flex items-center gap-2 px-1", isUser && "flex-row-reverse")}>
          <span
            className={cn(
              "text-[10px] font-medium",
              isUser ? "text-muted-foreground" : "text-indigo-600 dark:text-indigo-300",
            )}
          >
            {isUser ? "You" : "AI Voice"}
          </span>
          <span className="text-[10px] text-muted-foreground/70 tabular-nums">{formatTranscriptTime(timeSec)}</span>
        </div>
        <div className={cn("flex flex-col w-full min-w-0", line.pending && "opacity-70")}>
          <div
            className={cn(
              "rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-sm leading-relaxed shadow-sm",
              isUser
                ? "rounded-br-md bg-primary text-primary-foreground whitespace-pre-wrap"
                : "rounded-bl-md border border-primary/25 bg-[hsl(var(--ai-purple-light))] text-foreground",
            )}
          >
            {isUser ? (
              line.text
            ) : line.text ? (
              <TutorMessageProse text={lessonStepForDisplay(spokenListForDisplay(spokenMathForDisplay(line.text)))} className="break-words tutor-message-content" />
            ) : null}
            {images.length > 0 ? (
              <TextbookImageGallery
                images={images}
                token={accessToken}
                className={line.text ? undefined : "mt-0 pt-0 border-t-0"}
              />
            ) : null}
            {!isUser && glossaryTerms?.length ? <LessonGlossary terms={glossaryTerms} /> : null}
            {!isUser && lab && onOpenLab ? (
              <TutorLabChatCue
                lab={lab}
                onShow={() => onOpenLab(lab)}
                visibleInDock={activeLabKey === lab.key}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function ThinkingBubble() {
  return (
    <div className="flex gap-2.5 items-end min-w-0">
      <div className="h-8 w-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shrink-0 mb-0.5">
        <Bot className="h-4 w-4 text-white" />
      </div>
      <div className="min-w-0 flex flex-col gap-1 items-start max-w-[96%]">
        <span className="text-[10px] font-medium text-indigo-600 dark:text-indigo-300 px-1">AI Voice</span>
        <div className="rounded-2xl rounded-bl-md px-3.5 py-2.5 sm:px-4 sm:py-3 border border-primary/25 bg-[hsl(var(--ai-purple-light))] text-sm leading-relaxed shadow-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <span className="inline-flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:150ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:300ms]" />
            </span>
            <span>Composing reply…</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function VoiceTutor({
  subject,
  state,
  error,
  hint = "",
  transcript,
  accessToken,
  muted,
  level,
  callSeconds = 0,
  studentName,
  studentInitial,
  onStart,
  onMute,
  onInterrupt,
  onEnd,
  onSendText,
  micless = false,
  lessonCard = null,
  lessonBuild = null,
}: {
  /** Topic lesson in progress (voice lesson_step event); null outside lesson mode. */
  lessonCard?: LessonCardData | null;
  /** A picked lesson still being prepared (voice lesson_progress event). */
  lessonBuild?: LessonBuild | null;
  /** Session is running without a microphone (typing only). */
  micless?: boolean;
  subject: string;
  state: VoiceState;
  error: string;
  hint?: string;
  transcript: TranscriptLine[];
  accessToken?: string | null;
  muted: boolean;
  level: number;
  callSeconds?: number;
  studentName: string;
  studentInitial: string;
  onStart: () => void;
  onMute: () => void;
  onInterrupt: () => void;
  onEnd: () => void;
  onSendText?: (text: string, imageIds?: string[]) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [textInput, setTextInput] = useState("");
  const [sending, setSending] = useState(false);
  const [activeLab, setActiveLab] = useState<TutorLabPayload | null>(null);
  const tutorImage = useTutorImageAttach();
  const live = state !== "IDLE" && state !== "ENDED" && state !== "ERROR";
  const canInterrupt = state === "SPEAKING" || state === "THINKING";
  const tutorTurn = state === "SPEAKING" || state === "THINKING";
  const userTurn = (state === "LISTENING" || state === "INTERRUPTED" || state === "PROCESSING") && !muted;
  const studentActive = userTurn && level >= 0.02;
  const statusText = voiceStateHint(state, hint, subject || "your subject");
  const showThinking = state === "THINKING";
  const startDisabled = state === "CONNECTING" || state === "THINKING";
  const showCenterStart = !live && transcript.length === 0;

  const handleSendText = async () => {
    if (!live || !onSendText || sending || tutorImage.uploading) return;
    const trimmed = textInput.trim();
    if (!trimmed && !tutorImage.attached) return;
    try {
      setSending(true);
      const ids = await ensureUploadedImageIds(tutorImage.attached, tutorImage.setUploading);
      onSendText(trimmed || "Please help me with this image.", ids.length ? ids : undefined);
      setTextInput("");
      tutorImage.clear();
    } catch (e) {
      tutorImage.setAttachError(e instanceof Error ? e.message : "Could not upload the image.");
    } finally {
      setSending(false);
    }
  };

  // Each line keeps the call time it first appeared at; the parent's callSeconds drops to 0 when
  // the call ends, so it can't be used to time lines after the fact.
  const callStartRef = useRef<number | null>(null);
  const wasLiveRef = useRef(false);
  const lineTimesRef = useRef<Map<string, number>>(new Map());
  if (live && !wasLiveRef.current) {
    callStartRef.current = Date.now() - callSeconds * 1000;
  }
  wasLiveRef.current = live;
  if (!live && transcript.length === 0) lineTimesRef.current.clear();
  const entriesWithTime = useMemo(() => {
    const times = lineTimesRef.current;
    const start = callStartRef.current;
    return transcript.map((line) => {
      const key = `${line.role}:${line.turnId}`;
      let timeSec = times.get(key);
      if (timeSec == null) {
        timeSec = start == null ? 0 : Math.max(0, Math.floor((Date.now() - start) / 1000));
        times.set(key, timeSec);
      }
      return { line, timeSec };
    });
  }, [transcript]);

  const lastTutorTurnId = useMemo(() => {
    for (let i = transcript.length - 1; i >= 0; i--) {
      const l = transcript[i];
      if (l.role === "assistant" && l.text.trim()) return l.turnId;
    }
    return null;
  }, [transcript]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [transcript, showThinking, state, lessonBuild?.status]);

  useEffect(() => {
    if (transcript.length === 0) {
      setActiveLab(null);
      return;
    }
    const desktop =
      typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
    if (!desktop) return;
    for (let i = transcript.length - 1; i >= 0; i -= 1) {
      const line = transcript[i];
      if (line.role !== "assistant" || !line.text.trim()) continue;
      const payload = labPayloadFromMessage({
        messageId: `${line.turnId}`,
        mathLesson: line.mathLesson,
        scienceExperiment: line.scienceExperiment,
      });
      if (payload) {
        setActiveLab(payload);
        return;
      }
      // Latest assistant has no lab — clear a stale dock from a prior turn.
      setActiveLab(null);
      return;
    }
  }, [transcript]);

  return (
    <div className="flex flex-col h-full min-h-0 w-full overflow-hidden bg-background">
      <div
        className={cn(
          "shrink-0 border-b border-border px-3 py-2.5 sm:px-4 sm:py-3 transition-colors duration-300",
          tutorTurn
            ? "bg-indigo-500/10 dark:bg-indigo-500/10"
            : userTurn
              ? "bg-emerald-500/10 dark:bg-emerald-500/10"
              : "bg-muted/40",
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div
              className={cn(
                "h-11 w-11 sm:h-12 sm:w-12 rounded-full flex items-center justify-center shadow-md transition-all duration-300",
                tutorTurn
                  ? "bg-gradient-to-br from-indigo-500 via-violet-500 to-blue-600 ring-2 ring-indigo-400/50 ring-offset-2 ring-offset-background"
                  : userTurn
                    ? "bg-gradient-to-br from-emerald-500 to-teal-600 ring-2 ring-emerald-400/50 ring-offset-2 ring-offset-background"
                    : "bg-muted-foreground/30 ring-1 ring-border",
              )}
            >
              {tutorTurn ? (
                <Bot className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
              ) : (
                <span className="text-sm sm:text-base font-semibold text-white">{studentInitial}</span>
              )}
            </div>
            {(tutorTurn || studentActive) && (
              <span
                className={cn(
                  "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background animate-pulse",
                  tutorTurn ? "bg-indigo-500" : "bg-emerald-500",
                )}
              />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">
              {tutorTurn ? "AI Voice Tutor" : studentName}
            </p>
            <p className="text-xs text-muted-foreground truncate mt-0.5">{statusText}</p>
          </div>
          <div className="hidden sm:block w-24 shrink-0">
            <AiWaveform
              active={tutorTurn ? state === "SPEAKING" : studentActive}
              intensity={tutorTurn ? 0.72 : Math.max(0.35, 0.35 + level * 0.65)}
              variant={tutorTurn ? "ai" : "student"}
              className="w-full"
            />
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain scroll-smooth px-2 py-3 sm:px-3 bg-background"
      >
        <div className="w-full min-w-0 space-y-4">
          {showCenterStart ? (
            <div className="flex flex-col items-center justify-center text-center py-8 sm:py-12 px-4">
              <div className="h-16 w-16 rounded-2xl flex items-center justify-center mb-4 border bg-indigo-500/10 border-indigo-500/20">
                <Bot className="h-8 w-8 text-indigo-600 dark:text-indigo-300" />
              </div>
              <h3 className="text-base font-medium text-foreground mb-1">
                {state === "ERROR" ? "Connection lost" : "Start a conversation"}
              </h3>
              <p className="text-sm text-muted-foreground max-w-xs leading-relaxed mb-6">
                {state === "ERROR"
                  ? "Tap Try again and allow microphone access to reconnect."
                  : "Tap Start Talking and allow microphone access. Your tutor will reply with voice and text."}
              </p>
              <VoiceButton
                onClick={onStart}
                label={START_LABEL[state]}
                disabled={startDisabled}
              />
            </div>
          ) : null}

          {live && transcript.length === 0 && !showThinking ? (
            <div className="flex flex-col items-center justify-center text-center py-8 px-4">
              <p className="text-sm text-muted-foreground">
                {micless
                  ? "Your tutor is ready — type your question below."
                  : "Your tutor is ready — ask your question out loud."}
              </p>
            </div>
          ) : null}

          {entriesWithTime
            // Hold figures-only placeholders until spoken text arrives — avoids orphan
            // "AI Voice" bubbles that are just a caption + page number mid-thread.
            .filter(({ line }) => !(line.role === "assistant" && !line.text.trim()))
            .map(({ line, timeSec }) => (
              <Fragment key={`${line.turnId}-${line.role}`}>
                <MessageBubble
                  line={line}
                  timeSec={timeSec}
                  accessToken={accessToken}
                  activeLabKey={activeLab?.key ?? null}
                  onOpenLab={setActiveLab}
                  glossaryTerms={
                    live &&
                    lessonCard &&
                    line.role === "assistant" &&
                    line.turnId === lastTutorTurnId &&
                    lessonCard.phase === "check" &&
                    !lessonCard.sideQuestion &&
                    lessonCard.hardTerms?.length
                      ? lessonCard.hardTerms
                      : undefined
                  }
                />
                {/* Lesson progress + quick replies inside the chat, under the latest tutor
                    message (same as text chat) — not a separate pinned card. */}
                {live && lessonCard && line.role === "assistant" && line.turnId === lastTutorTurnId ? (
                  <div className="pl-[42px] pr-1">
                    <LessonProgress
                      card={lessonCard}
                      showActions={!!onSendText}
                      disabled={state === "THINKING" || state === "PROCESSING"}
                      onSay={(text) => onSendText?.(text)}
                    />
                  </div>
                ) : null}
              </Fragment>
            ))}

          {showThinking ? <ThinkingBubble /> : null}

          {/* Last in the chat, so it stays in view while the student asks other things. */}
          {live && lessonBuild ? (
            <div className="pl-[42px] pr-1">
              <LessonPreparing
                build={lessonBuild}
                disabled={state === "THINKING" || state === "PROCESSING"}
                onSay={onSendText ? (text) => onSendText(text) : undefined}
              />
            </div>
          ) : null}

          {error ? <p className="text-center text-sm text-destructive px-4">{error}</p> : null}
        </div>
      </div>

      <div className="shrink-0 border-t border-border bg-card/80 backdrop-blur-md">
        {live ? (
          <div className="flex items-center justify-center gap-1 sm:gap-1.5 px-4 pt-2.5 pb-1.5 sm:px-6">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                "h-10 w-10 rounded-full border",
                !muted
                  ? "text-primary border-primary/30 bg-primary/10 hover:bg-primary/15"
                  : "text-muted-foreground bg-muted border-border",
              )}
              onClick={onMute}
              aria-label={muted ? "Unmute microphone" : "Mute microphone"}
            >
              {!muted ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={!canInterrupt}
              className={cn(
                "h-9 w-9 rounded-full border",
                canInterrupt
                  ? "border-amber-500/40 text-amber-700 dark:text-amber-200 bg-amber-500/15 hover:bg-amber-500/25"
                  : "border-border text-muted-foreground bg-muted/50 cursor-not-allowed opacity-50",
              )}
              onClick={onInterrupt}
              aria-label="Interrupt Learn Mastro"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </Button>
            <Button
              type="button"
              size="icon"
              className="h-10 w-10 rounded-full bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-md ml-0.5"
              onClick={onEnd}
              aria-label="End call"
            >
              <PhoneOff className="h-4 w-4" />
            </Button>
          </div>
        ) : showCenterStart ? null : (
          <div className="flex flex-col items-center px-4 pt-4 sm:pt-5">
            <VoiceButton onClick={onStart} label={START_LABEL[state]} disabled={startDisabled} />
          </div>
        )}
        <div className="px-4 pb-3 sm:px-6 sm:pb-3.5">
          {tutorImage.attachError ? (
            <div className="mb-2 text-xs text-destructive">{tutorImage.attachError}</div>
          ) : null}
          <div className="flex items-center gap-2">
            <ImageAttachControl
              disabled={!live || sending || tutorImage.uploading}
              attached={tutorImage.attached}
              onChange={tutorImage.setAttached}
              onError={(msg) => tutorImage.setAttachError(msg)}
            />
            <Input
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (!live) return;
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendText();
                }
              }}
              placeholder={live ? "Type or speak your question…" : "Tap Start Talking, then type or speak…"}
              disabled={!live}
              className="flex-1 h-10 rounded-full bg-background border-border text-sm disabled:opacity-60"
            />
            <Button
              type="button"
              size="icon"
              className="h-10 w-10 shrink-0 rounded-full bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 text-white disabled:opacity-50"
              onClick={() => void handleSendText()}
              disabled={
                !live ||
                sending ||
                tutorImage.uploading ||
                (!textInput.trim() && !tutorImage.attached)
              }
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
      </div>
      {activeLab ? (
        <TutorLabDock lab={activeLab} onClose={() => setActiveLab(null)} mobileFullscreen />
      ) : null}
      </div>
    </div>
  );
}
