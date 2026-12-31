import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  BookOpen,
  Bot,
  Globe,
  Lightbulb,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  PencilLine,
  PhoneOff,
  Send,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/auth-store";
import { useAskAiTutorStore, type AskAiTutorMode } from "@/lib/ask-ai-tutor-store";
import { AiTutorButtonIcon } from "@/components/ai-tutor-button-icon";
import {
  clearAssistantHistory,
  getAssistantHistory,
  getStudentAssistantSuggestions,
  saveAssistantHistory,
  streamStudentAssistantMessage,
  type WebImage,
  type WebSource,
  type ConversationTurn,
} from "@/api/student-assistant";
import { studentFriendlyError } from "@/lib/student-messages";
import { AssistantMessageContent } from "@/components/assistant-message-content";
import {
  ImageAttachControl,
  ensureUploadedImageIds,
  useTutorImageAttach,
} from "@/components/image-attach-control";
import { TutorLabDock, type TutorLabPayload } from "@/components/tutor-lab-dock";
import { useVoiceTutor } from "@/hooks/voice/useVoiceTutor";
import { AiWaveform } from "@/components/voice/ai-waveform";
import type { VoiceState } from "@/types/voice";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
  imagePreviewUrl?: string;
  /** Safe-search web images when the student asked for a picture/map. */
  webImages?: WebImage[];
  webSources?: WebSource[];
}

function WebSources({ sources }: { sources: WebSource[] }) {
  if (!sources.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5" data-testid="web-sources">
      {sources.map((s) => (
        <a
          key={s.url}
          href={s.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex max-w-[14rem] items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
          title={s.title}
        >
          <span className="font-medium">[{s.n}]</span>
          <span className="truncate">{s.site}</span>
        </a>
      ))}
    </div>
  );
}

function WebImages({ images }: { images: WebImage[] }) {
  if (!images.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2" data-testid="web-images">
      {images.map((img) => (
        <a
          key={img.url}
          href={img.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="block overflow-hidden rounded-lg border border-border/60 bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          title={img.description || "Map or image"}
        >
          <img
            src={img.url}
            alt={img.description || "Related image"}
            className="h-24 w-auto max-w-[10rem] object-cover sm:h-28 sm:max-w-[12rem]"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        </a>
      ))}
    </div>
  );
}

const MODE_META: Record<
  AskAiTutorMode,
  {
    title: string;
    subtitle: string;
    placeholder: string;
    icon: typeof MessageCircle;
    fallbackPrompts: string[];
  }
> = {
  free: {
    title: "Ask Learn Mastro",
    subtitle: "Platform help + school questions — including outside the textbook",
    placeholder: "Ask about topics, homework, or progress…",
    icon: MessageCircle,
    fallbackPrompts: [],
  },
  ask: {
    title: "Ask Questions",
    subtitle: "Short textbook Q&A — out-of-book? Use Ask Learn Mastro",
    placeholder: "Ask a question from your textbook subjects…",
    icon: MessageCircle,
    fallbackPrompts: [
      "What is photosynthesis?",
      "How do I find the area of a triangle?",
    ],
  },
  practice: {
    title: "Practice Problems",
    subtitle: "Textbook practice problems — one at a time with feedback",
    placeholder: "Name a textbook topic you want to practice…",
    icon: PencilLine,
    fallbackPrompts: [
      "Give me a practice problem on fractions",
      "Practice linear equations",
    ],
  },
  explain: {
    title: "Explain a Topic",
    subtitle: "Step-by-step textbook explanation — not a quiz",
    placeholder: "Which topic should I explain?",
    icon: Lightbulb,
    fallbackPrompts: [
      "Explain photosynthesis step by step",
      "Explain how to add fractions",
    ],
  },
};

function voiceStatusLabel(state: VoiceState): string {
  switch (state) {
    case "CONNECTING":
      return "Connecting…";
    case "LISTENING":
    case "INTERRUPTED":
      return "Listening…";
    case "PROCESSING":
      return "Hearing you…";
    case "THINKING":
      return "Thinking…";
    case "SPEAKING":
      return "Speaking…";
    case "ERROR":
      return "Voice error";
    default:
      return "";
  }
}

function isVoiceLive(state: VoiceState, sessionId: string): boolean {
  if (sessionId) return state !== "ENDED" && state !== "ERROR" && state !== "IDLE";
  return state === "CONNECTING";
}

function AskAiTutorChat({
  mode,
  onClose,
}: {
  mode: AskAiTutorMode;
  onClose?: () => void;
}) {
  const { user, token } = useAuthStore();
  const [, setLocation] = useLocation();
  const meta = MODE_META[mode];
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>(meta.fallbackPrompts);
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [webSearch, setWebSearch] = useState(false);
  /** Voice turn numbers start again with every call. */
  const voiceCallRef = useRef(Date.now());
  const messagesRef = useRef<Message[]>([]);
  messagesRef.current = messages;
  const savedRef = useRef("");
  const tutorImage = useTutorImageAttach();
  const [activeLab, setActiveLab] = useState<TutorLabPayload | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const voiceEndRef = useRef<() => void>(() => undefined);
  /** Object URL waiting to attach to the next voice user transcript line. */
  const pendingVoiceImageRef = useRef<string | undefined>(undefined);
  /** turnId → local preview URL so voice merges keep the student upload visible. */
  const voiceImageByTurnRef = useRef<Map<number, string>>(new Map());

  const conversationHistory = useMemo(
    (): ConversationTurn[] =>
      messages
        .filter((m) => m.content.trim())
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content })),
    [messages],
  );

  const voice = useVoiceTutor({
    token: token || "",
    scope: null,
    agentMode: mode,
    conversationHistory,
    greet: false,
  });
  voiceEndRef.current = voice.end;

  const voiceLive = isVoiceLive(voice.state, voice.sessionId);

  useEffect(() => {
    let cancelled = false;
    setMessages([]);
    setInput("");
    setError(null);
    setBootLoading(true);
    (async () => {
      try {
        const [data, saved] = await Promise.all([
          getStudentAssistantSuggestions(mode),
          getAssistantHistory(mode).catch(() => []),
        ]);
        if (cancelled) return;
        setMessages(
          saved.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            createdAt: m.created_at ?? undefined,
            webImages: m.extras?.web_images as WebImage[] | undefined,
            webSources: m.extras?.web_sources as WebSource[] | undefined,
          })),
        );
        setSuggestedPrompts(
          (data.suggested_prompts.length
            ? data.suggested_prompts
            : MODE_META[mode].fallbackPrompts
          ).slice(0, 2)
        );
      } catch (e) {
        if (!cancelled) {
          setSuggestedPrompts(MODE_META[mode].fallbackPrompts);
          setError(studentFriendlyError(e, "Could not load assistant."));
        }
      } finally {
        if (!cancelled) setBootLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const saveChat = useCallback(() => {
    const rows = messagesRef.current
      .filter((m) => m.content.trim())
      .slice(-200)
      .map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        created_at: m.createdAt ?? null,
        extras: m.webImages || m.webSources ? { web_images: m.webImages, web_sources: m.webSources } : null,
      }));
    const key = JSON.stringify(rows);
    if (!rows.length || key === savedRef.current) return;
    savedRef.current = key;
    void saveAssistantHistory(mode, rows).catch(() => {
      savedRef.current = ""; // tried again with the next message
    });
  }, [mode]);

  // Saved once the answer (typed or spoken) has stopped growing, and when the window closes.
  useEffect(() => {
    if (streaming || bootLoading) return;
    const t = window.setTimeout(saveChat, 1000);
    return () => window.clearTimeout(t);
  }, [messages, streaming, bootLoading, saveChat]);

  const clearChat = async () => {
    if (!window.confirm("Delete this whole chat? You cannot get it back.")) return;
    try {
      if (!(await clearAssistantHistory(mode))) throw new Error("not saved");
      savedRef.current = "";
      setMessages([]);
      setActiveLab(null);
      setError(null);
    } catch {
      setError("Could not delete the chat. Please try again.");
    }
  };

  useEffect(() => {
    return () => {
      saveChat();
      voiceEndRef.current();
      streamAbortRef.current?.abort();
    };
  }, [saveChat]);

  // Merge voice transcript lines into the shared message list (including
  // in-progress assistant text so it appears while the tutor is speaking).
  useEffect(() => {
    if (!voice.transcript.length) {
      voiceCallRef.current = Date.now(); // what earlier calls said stays in the chat
      return;
    }
    const call = `v-${voiceCallRef.current}-`;
    setMessages((prev) => {
      const kept = prev.filter((m) => !m.id.startsWith(call));
      const times = new Map(prev.map((m) => [m.id, m.createdAt]));
      const voiceMsgs: Message[] = [];
      for (const line of voice.transcript) {
        if (!line.text && !(line.role === "user" && (line.userImageUrl || voiceImageByTurnRef.current.has(line.turnId)))) {
          continue;
        }
        let imagePreviewUrl: string | undefined;
        if (line.role === "user") {
          if (line.userImageUrl) {
            voiceImageByTurnRef.current.set(line.turnId, line.userImageUrl);
          } else if (
            pendingVoiceImageRef.current &&
            !voiceImageByTurnRef.current.has(line.turnId)
          ) {
            voiceImageByTurnRef.current.set(line.turnId, pendingVoiceImageRef.current);
            pendingVoiceImageRef.current = undefined;
          }
          imagePreviewUrl = voiceImageByTurnRef.current.get(line.turnId);
        }
        const id = `${call}${line.role === "user" ? "u" : "a"}-${line.turnId}`;
        voiceMsgs.push({
          id,
          createdAt: times.get(id) ?? new Date().toISOString(),
          role: line.role,
          content: line.text,
          imagePreviewUrl,
        });
      }
      return [...kept, ...voiceMsgs];
    });
  }, [voice.transcript]);

  useEffect(() => {
    return () => {
      for (const url of voiceImageByTurnRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      voiceImageByTurnRef.current.clear();
      if (pendingVoiceImageRef.current) {
        URL.revokeObjectURL(pendingVoiceImageRef.current);
        pendingVoiceImageRef.current = undefined;
      }
    };
  }, []);

  useEffect(() => {
    if (voice.error) setError(voice.error);
  }, [voice.error]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: streaming || voiceLive ? "auto" : "smooth",
    });
  }, [messages, streaming, voiceLive, voice.state]);

  const history = useCallback((): ConversationTurn[] => {
    return messages
      .filter((m) => m.content.trim())
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));
  }, [messages]);

  const sendMessage = async (text: string) => {
    const query = text.trim();
    const hasImage = Boolean(tutorImage.attached);
    if ((!query && !hasImage) || loading || streaming || tutorImage.uploading) return;

    setError(null);
    setInput("");

    let imageIds: string[] = [];
    try {
      imageIds = await ensureUploadedImageIds(tutorImage.attached, tutorImage.setUploading);
    } catch (e) {
      setError(studentFriendlyError(e, "Could not upload the image."));
      return;
    }

    const preview = tutorImage.attached?.file
      ? URL.createObjectURL(tutorImage.attached.file)
      : undefined;

    if (voiceLive && voice.sessionId) {
      const sent = voice.sendText(
        query || "Please help me with this image.",
        imageIds.length ? imageIds : undefined,
      );
      if (!sent) {
        if (preview) URL.revokeObjectURL(preview);
        setError("Could not send — reconnecting. Try again in a moment.");
        return;
      }
      // Keep the upload in chat; only clear the composer after a successful send.
      if (preview) pendingVoiceImageRef.current = preview;
      tutorImage.clear();
      return;
    }

    tutorImage.clear();

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: "user",
      content: query || "Please help me with this image.",
      createdAt: new Date().toISOString(),
      imagePreviewUrl: preview,
    };
    const assistantId = `a-${Date.now()}`;
    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: "assistant", content: "", createdAt: new Date().toISOString() }]);
    setLoading(true);
    setStreaming(true);
    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      await streamStudentAssistantMessage(
        query || "Please help me with this image.",
        {
          onToken: (chunk) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + chunk } : m
              )
            );
          },
          onImages: (webImages) => {
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, webImages } : m)));
          },
          onSources: (webSources) => {
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, webSources } : m)));
          },
        },
        history(),
        mode,
        imageIds.length ? imageIds : undefined,
        webSearch,
        controller.signal,
      );
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(studentFriendlyError(e, "Something went wrong. Please try again."));
      }
      // Keep whatever was already written; only an empty bubble goes.
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.trim()));
    } finally {
      setLoading(false);
      setStreaming(false);
      inputRef.current?.focus();
    }
  };

  const toggleVoice = () => {
    // Mic = mute/unmute while live; ending the session is PhoneOff only.
    // Previously this called end()/start(), which cleared transcript on unmute.
    if (voiceLive) {
      voice.setMuted((m) => !m);
      return;
    }
    void voice.start();
  };

  const firstName = user?.fullName?.split(" ")[0] || "Student";
  const status = voiceStatusLabel(voice.state);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 p-4 pb-6">
          {bootLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading your assistant…
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn("flex items-start gap-3", msg.role === "user" ? "justify-end" : "justify-start")}
                >
                  {msg.role === "assistant" && (
                    <Avatar className="mt-0.5 h-8 w-8 shrink-0 border border-primary/20">
                      <AvatarFallback className="bg-primary/10 text-primary">
                        <Bot className="h-4 w-4" />
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div
                    className={cn(
                      "max-w-[85%] text-sm leading-relaxed sm:max-w-[75%] min-w-0",
                      msg.role === "user" && "rounded-2xl px-4 py-2.5 bg-gradient-brand text-white",
                    )}
                  >
                    {msg.role === "assistant" ? (
                      msg.content ? (
                        <div className="space-y-2">
                          <AssistantMessageContent
                            content={msg.content}
                            isStreaming={
                              streaming && msg.id === messages[messages.length - 1]?.id
                            }
                            messageId={msg.id}
                            labPlacement="dock"
                            activeLabKey={activeLab?.key ?? null}
                            onOpenLab={setActiveLab}
                            bodyClassName="rounded-2xl px-4 py-2.5 border border-border/60 bg-card text-foreground shadow-sm"
                          />
                          {msg.webImages?.length ? (
                            <div className="px-1">
                              <WebImages images={msg.webImages} />
                            </div>
                          ) : null}
                          {msg.webSources?.length ? (
                            <div className="px-1">
                              <WebSources sources={msg.webSources} />
                            </div>
                          ) : null}
                        </div>
                      ) : streaming && msg.id === messages[messages.length - 1]?.id ? (
                        <div className="rounded-2xl px-4 py-2.5 border border-border/60 bg-card shadow-sm">
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        </div>
                      ) : null
                    ) : (
                      <div className="space-y-2">
                        {msg.imagePreviewUrl ? (
                          <img
                            src={msg.imagePreviewUrl}
                            alt="Attached"
                            className="max-h-40 max-w-full rounded-lg object-contain bg-black/20"
                          />
                        ) : null}
                        {msg.content ? (
                          <p className="whitespace-pre-wrap leading-[1.5]">{msg.content}</p>
                        ) : null}
                      </div>
                    )}
                  </div>
                  {msg.role === "user" && (
                    <Avatar className="mt-0.5 h-8 w-8 shrink-0">
                      <AvatarFallback className="bg-muted text-xs font-medium">
                        {firstName.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  )}
                </div>
              ))}

              {!loading && !bootLoading && suggestedPrompts.length > 0 && messages.length === 0 && (
                <div className="space-y-2 pt-2">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Sparkles className="h-3.5 w-3.5" />
                    Try asking
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {suggestedPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="rounded-full border border-border/70 bg-background px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 sm:text-sm"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}
            </>
          )}
          <div ref={messagesEndRef} />
        </div>
      </ScrollArea>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="shrink-0 border-t bg-background/90 px-4 py-3"
      >
        {voiceLive ? (
          <div className="mb-2 flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-2.5 py-1.5">
            <AiWaveform
              active={
                voice.state === "LISTENING" ||
                voice.state === "SPEAKING" ||
                voice.state === "PROCESSING"
              }
              intensity={voice.state === "SPEAKING" ? 0.55 : Math.max(0.15, voice.level)}
              variant={voice.state === "SPEAKING" ? "ai" : "student"}
              className="h-6 w-16 shrink-0"
            />
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {voice.hint || status || "Voice on"}
            </span>
            {voice.state === "SPEAKING" ||
            voice.state === "THINKING" ||
            voice.state === "PROCESSING" ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => voice.interrupt()}
                title="Interrupt"
              >
                <Square className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-destructive"
              onClick={() => voice.end()}
              title="End voice"
            >
              <PhoneOff className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : null}
        <div className="flex items-end gap-2">
          <ImageAttachControl
            disabled={bootLoading || loading || tutorImage.uploading}
            attached={tutorImage.attached}
            onChange={tutorImage.setAttached}
            onError={(msg) => setError(msg)}
          />
          <Textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder={voiceLive ? "Type while talking, or just speak…" : meta.placeholder}
            rows={1}
            className="min-h-11 max-h-32 resize-none py-2 leading-6 placeholder:text-xs sm:placeholder:text-sm !border-2 !border-slate-300 bg-white shadow-sm placeholder:text-slate-400 focus-visible:!border-primary dark:!border-slate-500 dark:bg-card"
            disabled={bootLoading || loading}
          />
          <Button
            type="button"
            size="icon"
            variant="outline"
            className={cn(
              "h-11 w-11 shrink-0",
              voiceLive && !voice.muted
                ? "border-emerald-500/40 text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40"
                : "border-slate-200 text-slate-400 bg-slate-50 opacity-70 dark:border-slate-600 dark:text-slate-500 dark:bg-slate-900/40",
            )}
            disabled={bootLoading || !token || voice.state === "CONNECTING"}
            onClick={toggleVoice}
            title={
              !voiceLive
                ? "Mic off — tap to talk"
                : voice.muted
                  ? "Mic muted — tap to unmute"
                  : "Mic on — tap to mute"
            }
            aria-pressed={voiceLive && !voice.muted}
            aria-label={
              !voiceLive
                ? "Turn microphone on"
                : voice.muted
                  ? "Unmute microphone"
                  : "Mute microphone"
            }
          >
            {voice.state === "CONNECTING" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : voiceLive && !voice.muted ? (
              <Mic className="h-4 w-4" />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
          </Button>
          {streaming ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 shrink-0"
              aria-label="Stop answering"
              onClick={() => streamAbortRef.current?.abort()}
            >
              <Square className="h-4 w-4" />
            </Button>
          ) : (
          <Button
            type="submit"
            size="icon"
            className="h-11 w-11 shrink-0 bg-gradient-brand"
            disabled={
              bootLoading ||
              loading ||
              tutorImage.uploading ||
              (!input.trim() && !tutorImage.attached)
            }
          >
            {loading || tutorImage.uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              "h-8 gap-1.5 rounded-full text-xs",
              webSearch
                ? "border-primary/50 bg-primary/10 text-primary hover:bg-primary/15"
                : "text-muted-foreground",
            )}
            disabled={voiceLive}
            onClick={() => setWebSearch((v) => !v)}
            aria-pressed={webSearch}
            title={webSearch ? "Web search on — answers use live web results" : "Search the web for your next question"}
          >
            <Globe className="h-3.5 w-3.5" />
            Web search
          </Button>
          {messages.length && !voiceLive && !streaming ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 text-xs text-muted-foreground"
              onClick={() => void clearChat()}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear chat
            </Button>
          ) : null}
          {mode === "free" ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="hidden h-8 gap-1.5 text-xs text-muted-foreground sm:inline-flex"
              onClick={() => {
                voice.end();
                onClose?.();
                setLocation("/ai-learning-studio");
              }}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Study a chapter
            </Button>
          ) : null}
        </div>
      </form>
      </div>
      {activeLab ? (
        <TutorLabDock lab={activeLab} onClose={() => setActiveLab(null)} mobileFullscreen />
      ) : null}
    </div>
  );
}

/** Modal popup for Ask AI Tutor / Quick Start modes — no subject/chapter picker. */
export function AskAiTutorDialog() {
  const open = useAskAiTutorStore((s) => s.open);
  const mode = useAskAiTutorStore((s) => s.mode);
  const setOpen = useAskAiTutorStore((s) => s.setAskAiTutorOpen);
  const meta = MODE_META[mode];
  const Icon = meta.icon;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="!flex h-[80dvh] w-[80vw] max-w-[80vw] flex-col gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-screen max-sm:max-w-none max-sm:rounded-none max-sm:border-0 [&>button]:right-3 [&>button]:top-3">
        <DialogHeader className="shrink-0 space-y-0 border-b px-4 py-3 pr-12 text-left">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-brand shadow-sm">
              {mode === "free" ? (
                <AiTutorButtonIcon className="h-7 w-7" />
              ) : (
                <Icon className="h-5 w-5 text-white" />
              )}
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base sm:text-lg">{meta.title}</DialogTitle>
              <DialogDescription className="text-xs sm:text-sm">{meta.subtitle}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {open ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <AskAiTutorChat key={mode} mode={mode} onClose={() => setOpen(false)} />
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
