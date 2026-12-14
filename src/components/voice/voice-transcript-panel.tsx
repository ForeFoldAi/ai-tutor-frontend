import { useEffect, useRef, useState } from "react";
import { spokenMathForDisplay } from "@/lib/spoken-math-display";
import { Bot, Paperclip, Send, Sparkles, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { TutorMessageProse } from "@/lib/render-tutor-text";
import {
  TextbookImageGallery,
  TextbookImagesRetrieving,
  type RelatedTextbookImage,
} from "@/components/assistant-message-content";
import {
  labPayloadFromMessage,
  TutorLabChatCue,
  TutorLabDock,
  type TutorLabPayload,
} from "@/components/tutor-lab-dock";
import type { MathLesson } from "@/types/math-lesson";
import type { ScienceExperiment } from "@/types/science-experiment";
import type { TranscriptEntry, VoiceRelatedImage } from "./voice-types";

function formatTranscriptTime(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

export function VoiceTranscriptPanel({
  entries,
  isTyping,
  streamingAssistantText,
  streamingRelatedImages,
  streamingMathLesson,
  streamingScienceExperiment,
  imagesRetrieving,
  imagesRetrievingHint,
  textInput,
  onTextInputChange,
  onSendText,
  onAttachImage,
  accessToken,
}: {
  entries: TranscriptEntry[];
  isTyping: boolean;
  streamingAssistantText?: string;
  streamingRelatedImages?: VoiceRelatedImage[];
  streamingMathLesson?: MathLesson | null;
  streamingScienceExperiment?: ScienceExperiment | null;
  imagesRetrieving?: boolean;
  imagesRetrievingHint?: string;
  textInput: string;
  onTextInputChange: (v: string) => void;
  onSendText: () => void;
  onAttachImage: () => void;
  accessToken?: string | null;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeLab, setActiveLab] = useState<TutorLabPayload | null>(null);
  const streamingImages = (streamingRelatedImages ?? []) as RelatedTextbookImage[];
  const showStreamingImages = streamingImages.length > 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [
    entries,
    isTyping,
    streamingAssistantText,
    streamingRelatedImages,
    streamingMathLesson,
    streamingScienceExperiment,
  ]);

  useEffect(() => {
    if (isTyping) return;
    const desktop =
      typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
    if (!desktop) return;
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const entry = entries[i];
      if (entry.role !== "assistant") continue;
      const payload = labPayloadFromMessage({
        messageId: entry.id,
        mathLesson: entry.mathLesson,
        scienceExperiment: entry.scienceExperiment,
      });
      if (payload) {
        setActiveLab(payload);
        return;
      }
      // Latest assistant has no lab — clear a stale dock from a prior turn.
      setActiveLab(null);
      return;
    }
  }, [entries, isTyping]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-950/80">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2 text-slate-200">
          <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
          <span className="text-xs font-semibold uppercase tracking-wide">Live transcript</span>
        </div>
        <Badge variant="outline" className="bg-emerald-500/10 text-[10px] text-emerald-400 border-emerald-500/40">
          Auto-saving
        </Badge>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden overscroll-y-contain scroll-smooth px-3 py-3 sm:px-4 sm:py-4"
          >
            {entries.length === 0 && !isTyping ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Your conversation will appear here. Speak or type to begin.
              </p>
            ) : null}
            {entries.map((entry) => (
              <TranscriptBubble
                key={entry.id}
                entry={entry}
                accessToken={accessToken}
                activeLabKey={activeLab?.key ?? null}
                onOpenLab={setActiveLab}
              />
            ))}

            {isTyping ? (
              <div className="flex items-start gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 sm:h-8 sm:w-8">
                  <Bot className="h-3.5 w-3.5 text-white sm:h-4 sm:w-4" />
                </div>
                <div
                  className={cn(
                    "flex min-w-0 flex-col gap-3",
                    streamingImagesOrLab(
                      streamingImages.length > 0 || showStreamingImages,
                      streamingMathLesson,
                      streamingScienceExperiment,
                    )
                      ? "w-full max-w-full"
                      : "max-w-[92%]",
                  )}
                >
                  <p className="px-1 text-[10px] uppercase tracking-wide text-indigo-300">AI Voice</p>
                  <div className="min-w-0 rounded-2xl rounded-tl-md border border-white/10 bg-slate-800/90 px-3 py-2.5 sm:px-4 sm:py-3">
                    {!streamingAssistantText ? (
                      <div className="flex items-center gap-1.5 text-sm text-slate-400">
                        <span className="inline-flex gap-1">
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-400 [animation-delay:0ms]" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-400 [animation-delay:150ms]" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-400 [animation-delay:300ms]" />
                        </span>
                        <span>Typing…</span>
                      </div>
                    ) : (
                      <div className="flex w-full min-w-0 flex-col" data-layout="text-top-images-row">
                        <TutorMessageProse
                          text={spokenMathForDisplay(streamingAssistantText)}
                          className="break-words text-slate-200 tutor-message-content"
                        >
                          <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-indigo-400 align-middle" />
                        </TutorMessageProse>
                        {showStreamingImages ? (
                          <TextbookImageGallery
                            images={streamingImages}
                            token={accessToken}
                            className="border-white/10 [&_figcaption]:border-white/10 [&_figcaption]:text-slate-400 [&_figure]:border-white/15 [&_figure]:bg-slate-900/60"
                          />
                        ) : imagesRetrieving ? (
                          <TextbookImagesRetrieving
                            hint={imagesRetrievingHint}
                            className="border-white/10 [&>div]:border-white/15 [&>div]:bg-slate-900/40 [&_p]:text-slate-300"
                          />
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="shrink-0 border-t border-white/10 bg-slate-900/80 p-2 sm:p-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 rounded-full text-slate-300 hover:bg-white/10 sm:h-10 sm:w-10"
                onClick={onAttachImage}
                aria-label="Attach image"
              >
                <Paperclip className="h-4 w-4" />
              </Button>
              <Input
                value={textInput}
                onChange={(e) => onTextInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    onSendText();
                  }
                }}
                placeholder="Type a message or question…"
                className="h-9 flex-1 rounded-full border-white/10 bg-slate-800/80 text-sm text-white placeholder:text-slate-500 sm:h-10"
              />
              <Button
                type="button"
                size="icon"
                className="h-9 w-9 shrink-0 rounded-full bg-gradient-to-r from-indigo-500 to-violet-600 text-white hover:from-indigo-400 hover:to-violet-500 sm:h-10 sm:w-10"
                onClick={onSendText}
                disabled={!textInput.trim()}
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </Button>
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

function streamingImagesOrLab(
  hasImages: boolean,
  math?: MathLesson | null,
  science?: ScienceExperiment | null,
) {
  return hasImages || Boolean(math) || Boolean(science);
}

function TranscriptBubble({
  entry,
  accessToken,
  activeLabKey,
  onOpenLab,
}: {
  entry: TranscriptEntry;
  accessToken?: string | null;
  activeLabKey?: string | null;
  onOpenLab?: (lab: TutorLabPayload) => void;
}) {
  const isUser = entry.role === "user";
  const label = isUser ? "You" : "AI Voice";
  const images = (entry.images ?? []) as RelatedTextbookImage[];
  const hasImages = images.length > 0;
  const lab =
    !isUser
      ? labPayloadFromMessage({
          messageId: entry.id,
          mathLesson: entry.mathLesson,
          scienceExperiment: entry.scienceExperiment,
        })
      : null;

  return (
    <div className={cn("flex items-start gap-2", isUser && "flex-row-reverse")}>
      <div
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full sm:h-8 sm:w-8",
          isUser ? "bg-slate-600" : "bg-gradient-to-br from-indigo-500 to-violet-600",
        )}
      >
        {isUser ? (
          <User className="h-3.5 w-3.5 text-white sm:h-4 sm:w-4" />
        ) : (
          <Bot className="h-3.5 w-3.5 text-white sm:h-4 sm:w-4" />
        )}
      </div>
      <div
        className={cn(
          "flex min-w-0 flex-col",
          isUser ? "max-w-[88%] items-end" : hasImages ? "w-full max-w-full items-start" : "max-w-[92%] items-start",
        )}
      >
        <div className="mb-1 flex items-center gap-2">
          <span
            className={cn(
              "text-[10px] font-semibold uppercase tracking-wide",
              isUser ? "text-slate-400" : "text-indigo-300",
            )}
          >
            {label}
          </span>
          <span className="tabular-nums text-[10px] text-slate-500">{formatTranscriptTime(entry.timeSec)}</span>
        </div>
        {isUser ? (
          <div className="w-full min-w-0 overflow-hidden whitespace-pre-wrap rounded-2xl rounded-tr-md border border-indigo-400/20 bg-indigo-500/25 px-3 py-2.5 text-sm leading-relaxed text-slate-100 sm:px-4 sm:py-3">
            {entry.text ? <p className="whitespace-pre-wrap">{entry.text}</p> : null}
            {entry.userImageUrl ? (
              <div className="mt-2 overflow-hidden rounded-lg border border-white/10 bg-black/30">
                <img src={entry.userImageUrl} alt="Shared" className="max-h-36 w-full object-contain" />
                {entry.userImageCaption ? (
                  <p className="border-t border-white/10 px-2 py-1.5 text-xs text-slate-400">
                    {entry.userImageCaption}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div
            className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-white/10 bg-slate-800/90 px-3 py-2.5 text-sm leading-relaxed text-slate-100 sm:px-4 sm:py-3"
            data-layout="text-top-images-row"
          >
            {entry.text ? (
              <TutorMessageProse text={spokenMathForDisplay(entry.text)} className="break-words tutor-message-content" />
            ) : null}
            {hasImages ? (
              <TextbookImageGallery
                images={images}
                token={accessToken}
                className="border-white/10 [&_figcaption]:border-white/10 [&_figcaption]:text-slate-400 [&_figure]:border-white/15 [&_figure]:bg-slate-900/60"
              />
            ) : null}
            {lab && onOpenLab ? (
              <TutorLabChatCue
                lab={lab}
                onShow={() => onOpenLab(lab)}
                visibleInDock={activeLabKey === lab.key}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
