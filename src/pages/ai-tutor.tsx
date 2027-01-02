import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Bot,
  Send,
  Sparkles,
  Lightbulb,
  FileText,
  Loader2,
  Plus,
  MessageSquare,
  Trash2,
  Upload,
  X,
  ChevronRight,
  Volume2,
  Square,
  ArrowLeft,
  History,
  CheckCircle2,
  Pencil,
  MapPin,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import { getHttpApiBase, getVoiceHttpBase } from "@/lib/api-base";
import { authFetch } from "@/api";
import { knownStudentMessage, MSG, studentFriendlyApiError, studentFriendlyError } from "@/lib/student-messages";
import {
  AssistantMessageContent,
  type RelatedTextbookImage,
} from "@/components/assistant-message-content";
import {
  ImageAttachControl,
  ensureUploadedImageIds,
  useTutorImageAttach,
} from "@/components/image-attach-control";
import { TutorLabDock, type TutorLabPayload } from "@/components/tutor-lab-dock";
import type { MathLesson } from "@/types/math-lesson";
import type { ScienceExperiment } from "@/types/science-experiment";
import { cn } from "@/lib/utils";
import { Mp3StreamPlayer } from "@/lib/mp3-stream-player";
import {
  buildStartLearningGreeting,
  hasGreetSearchParam,
  stripGreetSearchParam,
} from "@/lib/tutor-greeting";
import { chapterSelectionPath } from "@/lib/tutor-chapter-nav";
import { useStudySession } from "@/hooks/use-study-session";
import {
  chapterTopicsKey,
  completeLearningChapter,
  getChapterTopics,
  getTutorChapterChat,
  saveTutorChapterChat,
  type TutorChatApi,
  type TutorChatExtrasApi,
  type TutorChatMessageApi,
  type TutorSourceApi,
  type TopicPointerApi,
  topicPointerLabel,
} from "@/api/learning";
import { toast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { LEARNING_OVERVIEW_KEY } from "@/hooks/use-learning-overview";
import { STUDENT_DASHBOARD_KEY } from "@/hooks/use-student-dashboard";
import { ChapterTopicsPopover, topicPickPrompt } from "@/components/learning/chapter-topics-popover";
import { LESSON_ACTIONS, LessonProgress } from "@/components/learning/lesson-progress";
import { LessonPreparing } from "@/components/learning/lesson-preparing";
import {
  postJson,
  scopeBody,
  textLessonTurn,
  type LessonScope,
  type TextLesson,
  type TutorReplyMode,
} from "@/lib/text-lesson";
import { useLessonPlace } from "@/lib/lesson-place";
import { startLessonBuild, type LessonBuildHandle } from "@/lib/lesson-build";
import type { LessonBuild } from "@/types/voice";
import { voiceTextForDisplay } from "@/lib/lesson-step-display";
import { ReplyModeToggle } from "@/components/learning/reply-mode-toggle";
import {
  lessonCard as lessonCardFor,
  sceneMathLesson,
  type LessonCard as LessonCardData,
  type LessonInteractive,
  dropClosingQuestion,
  type TopicLessonPayload,
} from "@/lib/topic-lesson";
import { ChapterResumeCard, CurrentTopicLine } from "@/components/learning/chapter-resume-card";
import { AnswerFooter } from "@/components/learning/answer-footer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export type { RelatedTextbookImage };

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  relatedImages?: RelatedTextbookImage[];
  mathLesson?: MathLesson | null;
  scienceExperiment?: ScienceExperiment | null;
  imagePreviewUrl?: string;
  /** Long chapter taught in parts: the next part the Continue button asks for. */
  continuePart?: number;
  continueParts?: number;
  /** Textbook sections / pages the answer was built from. */
  sources?: TutorSourceApi[];
  /** false = nothing relevant was found in the chapter for this answer. */
  grounded?: boolean;
  /** Failure / stopped placeholder: never sent back to the tutor as history. */
  isError?: boolean;
  channel?: "text" | "voice";
  /** The chapter topic / part this answer taught (chip above the answer). */
  topicTag?: TopicPointerApi | null;
  /** Every equation was checked (SymPy) or the answer was solved exactly — "Checked ✓". */
  checked?: boolean;
  rating?: "up" | "down";
  /** Topic lesson step this answer belongs to: progress + quick replies under it. */
  lessonCard?: LessonCardData;
}

function extrasFromMessage(m: Message): TutorChatExtrasApi | undefined {
  const x: TutorChatExtrasApi = {};
  if (m.relatedImages?.length) x.related_images = m.relatedImages;
  if (m.mathLesson) x.math_lesson = m.mathLesson;
  if (m.scienceExperiment) x.science_experiment = m.scienceExperiment;
  if (m.continuePart) x.continue_part = m.continuePart;
  if (m.continueParts) x.continue_parts = m.continueParts;
  if (m.sources?.length) x.sources = m.sources;
  if (typeof m.grounded === "boolean") x.grounded = m.grounded;
  if (m.isError) x.is_error = true;
  if (m.channel) x.channel = m.channel;
  if (m.topicTag) x.topic_tag = m.topicTag;
  if (m.checked) x.checked = true;
  if (m.rating) x.rating = m.rating;
  if (m.lessonCard) x.lesson_card = m.lessonCard;
  return Object.keys(x).length ? x : undefined;
}

function toApiMessage(m: Message): TutorChatMessageApi {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    created_at: m.timestamp.toISOString(),
    extras: extrasFromMessage(m) ?? null,
  };
}

/** Placeholder texts that are not real answers (also from chats saved before is_error existed). */
const NON_ANSWER_TEXTS = new Set<string>();

interface Conversation {
  id: string;
  title: string;
  messages: Message[];
}

function mapApiMessages(rows: TutorChatMessageApi[]): Message[] {
  return rows
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => {
      const x = m.extras ?? {};
      return {
        id: m.id,
        role: m.role as "user" | "assistant",
        content: m.content,
        timestamp: m.created_at ? new Date(m.created_at) : new Date(),
        relatedImages: Array.isArray(x.related_images)
          ? (x.related_images as RelatedTextbookImage[])
          : undefined,
        mathLesson: (x.math_lesson as MathLesson | undefined) ?? undefined,
        scienceExperiment: (x.science_experiment as ScienceExperiment | undefined) ?? undefined,
        continuePart: x.continue_part,
        continueParts: x.continue_parts,
        sources: x.sources,
        grounded: x.grounded,
        isError: x.is_error || NON_ANSWER_TEXTS.has(m.content.trim()),
        channel: x.channel,
        topicTag: x.topic_tag ?? undefined,
        checked: x.checked === true || undefined,
        rating: x.rating,
        lessonCard:
          x.lesson_card && typeof x.lesson_card === "object" ? (x.lesson_card as LessonCardData) : undefined,
      };
    });
}

function conversationsFromTutorChat(
  data: TutorChatApi,
  fallbackTitle: string
): { conversations: Conversation[]; activeId: string | null } {
  const threadSource = (
    data.threads && data.threads.length > 0
      ? data.threads
      : data.messages.length > 0
        ? [
            {
              id: data.active_thread_id || `chapter-${data.chapter_id}`,
              title: fallbackTitle,
              messages: data.messages,
              updated_at: data.updated_at,
            },
          ]
        : []
  ).filter(
    (t) => (t.messages?.length ?? 0) > 0 || t.id === data.active_thread_id
  );

  const conversations = [...threadSource]
    .sort((a, b) => {
      const at = a.updated_at ? Date.parse(a.updated_at) : 0;
      const bt = b.updated_at ? Date.parse(b.updated_at) : 0;
      return bt - at;
    })
    .map((t) => ({
      id: t.id,
      title: t.title || fallbackTitle,
      messages: mapApiMessages(t.messages ?? []),
    }));
  const activeId =
    data.active_thread_id && conversations.some((c) => c.id === data.active_thread_id)
      ? data.active_thread_id
      : conversations[0]?.id ?? null;
  return { conversations, activeId };
}

const quickActions = [
  { label: "Explain simpler", icon: Lightbulb, prompt: "Can you explain that in simpler terms?" },
  { label: "Give example", icon: FileText, prompt: "Can you give me an example?" },
  { label: "Summarize", icon: MessageSquare, prompt: "Can you summarize the key points?" },
];

// API URL from environment variable
const API_URL = getHttpApiBase();

// Voice API URL from environment
const VOICE_URL = getVoiceHttpBase();

// Upload PDF file
const uploadPDF = async (file: File): Promise<void> => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await authFetch("/upload", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(studentFriendlyApiError(errorText, response.status, MSG.uploadFailed));
  }
};

interface ChapterContext {
  board: string;
  classLevel: string;
  subject: string;
  subjectId: string | null;
  chapterIds: string[];
  chapterNames: string[];
  agentMode: "ask" | "practice" | "explain" | null;
  topic?: string | null;
}

function useChapterContext(): ChapterContext | null {
  const [location] = useLocation();
  return useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const board = params.get("board");
    const classLevel = params.get("class");
    const subject = params.get("subject");
    const chaptersRaw = params.get("chapters");
    if (!board || !classLevel || !subject || !chaptersRaw) return null;
    const rawMode = (params.get("agentMode") || "").toLowerCase();
    const agentMode =
      rawMode === "ask" || rawMode === "practice" || rawMode === "explain" ? rawMode : null;
    const topic = params.get("topic")?.trim() || null;
    return {
      board,
      classLevel,
      subject,
      subjectId: params.get("subjectId"),
      chapterIds: chaptersRaw.split(",").filter(Boolean),
      chapterNames: (params.get("chapterNames") || "").split("||").filter(Boolean),
      agentMode,
      topic,
    };
    // location changes when Resume / chapter links navigate; search must be re-read.
  }, [location]);
}

const sendChatMessage = async (query: string, signal?: AbortSignal): Promise<string> => {
  const response = await authFetch("/chat", {
    method: "POST",
    signal,
    body: JSON.stringify({ query }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(studentFriendlyApiError(errorText, response.status, MSG.chatFailed));
  }

  const data = await response.json();
  return data.answer || "";
};

function buildConversationHistory(
  messages: Message[],
  maxTurns = 12,
): Array<{ role: string; content: string }> {
  return messages
    .filter((m) => m.content.trim().length > 0 && !m.isError && !NON_ANSWER_TEXTS.has(m.content.trim()))
    .slice(-maxTurns)
    .map((m) => ({ role: m.role, content: m.content }));
}

/** Tutor state the backend hands back in "done" and expects on the next turn of the same chat. */
type TutorTurnState = {
  quiz_state?: Record<string, unknown> | null;
  prefers_short?: boolean;
  explained_points?: string[];
  /** Request only: which part of a long chapter walkthrough to teach (Continue button). */
  overview_part?: number;
};

/** Sent in "done" after a part of a long chapter walkthrough that has more parts. */
type OverviewContinue = { overview_next_part?: number; overview_parts?: number };

/** Sent in "done": where the answer came from and whether the model actually answered. */
type AnswerMeta = {
  sources?: TutorSourceApi[];
  grounded?: boolean;
  llm_failed?: boolean;
  topic_tag?: TopicPointerApi | null;
  checked?: boolean;
  /** The answer stopped before its end (length limit, or the connection dropped). */
  truncated?: boolean;
};

/** Resolve a lesson-step interactive (lab / math visual) without a free-form chat turn. */
async function resolveLessonInteractive(
  interactive: LessonInteractive,
  ctx: ChapterContext,
  signal?: AbortSignal,
): Promise<{ mathLesson?: MathLesson | null; scienceExperiment?: ScienceExperiment | null } | null> {
  try {
    const res = await authFetch("/auth/topic-lesson/interactive", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: interactive.kind,
        query: interactive.query,
        experiment_type: interactive.experimentType,
        topic_key: interactive.topicKey,
        board: ctx.board,
        class_level: ctx.classLevel,
        subject_name: ctx.subject,
        chapter_ids: ctx.chapterIds,
        chapter: ctx.chapterNames[0] || "",
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      math_lesson?: MathLesson | null;
      science_experiment?: ScienceExperiment | null;
    };
    return {
      mathLesson: data.math_lesson ?? null,
      scienceExperiment: data.science_experiment ?? null,
    };
  } catch {
    return null;
  }
}

async function streamChapterChatMessage(
  query: string,
  ctx: ChapterContext,
  handlers: {
    onToken: (chunk: string) => void;
    onImages: (images: RelatedTextbookImage[]) => void;
    onCleanAnswer?: (content: string) => void;
    onMathLesson?: (lesson: MathLesson, cleanAnswer: string) => void;
    onScienceExperiment?: (experiment: ScienceExperiment, cleanAnswer: string) => void;
    onStatus?: (stage: string) => void;
    onDone?: (state: TutorTurnState, more: OverviewContinue, meta: AnswerMeta) => void;
  },
  conversationHistory?: Array<{ role: string; content: string }>,
  imageIds?: string[],
  turnState?: TutorTurnState,
  signal?: AbortSignal,
  lessonContext?: string,
): Promise<string> {
  const res = await authFetch("/auth/chat/stream", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      board: ctx.board,
      class_level: ctx.classLevel,
      subject_name: ctx.subject,
      chapter_ids: ctx.chapterIds,
      chapter: ctx.chapterNames[0] || "",
      chapter_names: ctx.chapterNames,
      conversation_history: conversationHistory ?? [],
      agent_mode: ctx.agentMode ?? undefined,
      image_ids: imageIds?.length ? imageIds : undefined,
      quiz_state: turnState?.quiz_state ?? undefined,
      prefers_short: turnState?.prefers_short ?? false,
      explained_points: turnState?.explained_points ?? undefined,
      overview_part: turnState?.overview_part ?? undefined,
      lesson_context: lessonContext || undefined,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(studentFriendlyApiError(text, res.status, MSG.streamFailed));
  }
  if (!res.body) {
    throw new Error(MSG.streamFailed);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";
  let finished = false;

  const parseLine = (trimmed: string) => {
    if (!trimmed) return;
    let evt: {
      type?: string;
      content?: string;
      images?: RelatedTextbookImage[];
      lesson?: MathLesson;
      experiment?: ScienceExperiment;
      clean_answer?: string;
      stage?: string;
      equations_checked?: number;
      equations_verified?: boolean;
      math_engine_solved?: boolean;
    } & TutorTurnState &
      OverviewContinue &
      AnswerMeta;
    try {
      evt = JSON.parse(trimmed);
    } catch {
      return;
    }
    if (evt.type === "token" && evt.content) {
      full += evt.content;
      handlers.onToken(evt.content);
    } else if (evt.type === "related_images" && Array.isArray(evt.images)) {
      handlers.onImages(evt.images);
    } else if (evt.type === "clean_answer" && evt.content) {
      full = evt.content;
      handlers.onCleanAnswer?.(evt.content);
    } else if (evt.type === "math_lesson" && evt.lesson) {
      const clean = (evt.clean_answer ?? "").trim();
      if (clean) full = clean;
      handlers.onMathLesson?.(evt.lesson, clean || full);
    } else if (evt.type === "science_experiment" && evt.experiment) {
      const clean = (evt.clean_answer ?? "").trim();
      if (clean) full = clean;
      handlers.onScienceExperiment?.(evt.experiment, clean || full);
    } else if (evt.type === "status" && evt.stage) {
      handlers.onStatus?.(evt.stage);
    } else if (evt.type === "done") {
      finished = true;
      handlers.onDone?.(
        {
          quiz_state: evt.quiz_state ?? null,
          prefers_short: evt.prefers_short,
          explained_points: evt.explained_points,
        },
        { overview_next_part: evt.overview_next_part, overview_parts: evt.overview_parts },
        {
          sources: Array.isArray(evt.sources) ? evt.sources : undefined,
          grounded: typeof evt.grounded === "boolean" ? evt.grounded : undefined,
          llm_failed: evt.llm_failed === true,
          truncated: evt.truncated === true,
          topic_tag: evt.topic_tag && typeof evt.topic_tag === "object" ? evt.topic_tag : undefined,
          checked:
            evt.math_engine_solved === true ||
            (evt.equations_verified === true && Number(evt.equations_checked ?? 0) > 0),
        },
      );
    }
  };

  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch (err) {
      // Student pressed Stop: keep what was already written.
      if (signal?.aborted) return full;
      throw err;
    }
    const { done, value } = chunk;
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      parseLine(line.trim());
    }
  }
  if (buffer.trim()) {
    parseLine(buffer.trim());
  }
  // The server always ends with "done": without it the connection dropped mid-answer.
  if (!finished && !signal?.aborted) throw new Error("stream ended early");

  return full;
}

const STOPPED_TEXT = "Stopped. Ask again whenever you're ready.";
NON_ANSWER_TEXTS.add(STOPPED_TEXT);
NON_ANSWER_TEXTS.add(MSG.tutorError);

const STREAM_STATUS_TEXT: Record<string, string> = {
  searching: "Looking in your chapter…",
  thinking: "Writing your answer…",
  checking: "Checking the working…",
  waiting: "Lots of students are asking right now — you're next…",
};

export default function AITutorPage() {
  const { user, token } = useAuthStore();
  const [, setLocation] = useLocation();
  const chapterCtx = useChapterContext();
  const queryClient = useQueryClient();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const tutorImage = useTutorImageAttach();
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isVoiceLoading, setIsVoiceLoading] = useState(false);
  const [isVoicePlaying, setIsVoicePlaying] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [chapterCompleted, setChapterCompleted] = useState(false);
  // "Mark complete" with topics still left asks first (titles shown in the dialog).
  const [confirmComplete, setConfirmComplete] = useState<{ left: string[] } | null>(null);
  const [topicsOpen, setTopicsOpen] = useState(false);
  // Resume card: shown when the chapter opens, until the student sends something or hides it.
  const [resumeHidden, setResumeHidden] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const latestMessageRef = useRef<HTMLDivElement>(null);
  const wasStreamingRef = useRef(false);
  const [activeLab, setActiveLab] = useState<TutorLabPayload | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chatVoicePlayerRef = useRef<Mp3StreamPlayer | null>(null);
  const chatVoiceAbortRef = useRef<AbortController | null>(null);
  /** In-flight text answer; Stop aborts it and keeps what was already written. */
  const chatStreamAbortRef = useRef<AbortController | null>(null);
  const lastVoicedMessageId = useRef<string | null>(null);
  const lastVoiceUrl = useRef<string | null>(null);
  const tutorTurnStateRef = useRef<Record<string, TutorTurnState>>({});
  /** Topic lesson in progress, per conversation (lib/text-lesson.ts). */
  const textLessonsRef = useRef<Record<string, TextLesson>>({});
  const [lessonCardData, setLessonCardData] = useState<LessonCardData | null>(null);
  /** Normal reply / Topic lesson toggle; each visit starts on Normal reply. */
  const [replyMode, setReplyMode] = useState<TutorReplyMode>("lesson"); // Learning is the default; Revision is one tap away.
  /** Picked lesson being built in the background; its card sits at the end of that conversation. */
  const lessonBuildRef = useRef<{ conversationId: string; handle: LessonBuildHandle } | null>(null);
  const [lessonBuild, setLessonBuild] = useState<LessonBuild | null>(null);
  const stopLessonBuild = useCallback(() => {
    lessonBuildRef.current?.handle.stop();
    lessonBuildRef.current = null;
    setLessonBuild(null);
  }, []);
  useEffect(() => stopLessonBuild, [stopLessonBuild]);
  const saveFailedRef = useRef(false);
  const previewUrlsRef = useRef<string[]>([]);
  const startGreetingHandledRef = useRef(false);
  const chatHydratedRef = useRef(false);
  const chatHydratingRef = useRef(false);
  const sendWaitingRef = useRef(false);
  const skipNextPersistRef = useRef(false);
  const allowEmptyPersistRef = useRef(false);
  const persistSnapshotRef = useRef<{
    chapterId: number | null;
    subject: string;
    threadId: string | null;
    messages: Message[];
    hydrated: boolean;
  }>({ chapterId: null, subject: "", threadId: null, messages: [], hydrated: false });

  const primaryChapterId = chapterCtx?.chapterIds[0]
    ? Number(chapterCtx.chapterIds[0])
    : null;
  const lessonPlace = useLessonPlace(primaryChapterId);
  // A new chapter shows its resume card again.
  useEffect(() => {
    setResumeHidden(false);
  }, [primaryChapterId]);
  const turnStateKey = primaryChapterId != null ? `tutorTurnState:${primaryChapterId}` : null;

  useEffect(() => {
    if (!turnStateKey) return;
    try {
      const raw = window.sessionStorage.getItem(turnStateKey);
      tutorTurnStateRef.current = raw ? (JSON.parse(raw) as Record<string, TutorTurnState>) : {};
    } catch {
      tutorTurnStateRef.current = {};
    }
  }, [turnStateKey]);

  const lessonKey = primaryChapterId != null ? `tutorLesson:${primaryChapterId}` : null;
  useEffect(() => {
    if (!lessonKey) return;
    try {
      const raw = window.sessionStorage.getItem(lessonKey);
      textLessonsRef.current = raw ? (JSON.parse(raw) as Record<string, TextLesson>) : {};
    } catch {
      textLessonsRef.current = {};
    }
  }, [lessonKey]);
  const saveLessons = useCallback(() => {
    if (!lessonKey) return;
    try {
      window.sessionStorage.setItem(lessonKey, JSON.stringify(textLessonsRef.current));
    } catch {
      /* quota / private mode: the lesson just won't survive a reload */
    }
  }, [lessonKey]);
  const activeConversationId = activeConversation?.id;
  useEffect(() => {
    const l = activeConversationId ? textLessonsRef.current[activeConversationId] : undefined;
    setLessonCardData(l && !l.paused ? lessonCardFor(l) : null);
    // The build belongs to the conversation it was asked in.
    if (lessonBuildRef.current && lessonBuildRef.current.conversationId !== activeConversationId) stopLessonBuild();
  }, [activeConversationId, lessonKey, stopLessonBuild]);

  const saveTurnState = useCallback(() => {
    if (!turnStateKey) return;
    try {
      window.sessionStorage.setItem(turnStateKey, JSON.stringify(tutorTurnStateRef.current));
    } catch {
      /* private mode / quota: quiz state just won't survive a reload */
    }
  }, [turnStateKey]);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, []);

  const persistChapterChat = useCallback(
    (
      chapterId: number,
      messages: Message[],
      subject: string,
      opts: {
        allowEmpty?: boolean;
        threadId?: string | null;
        activeThreadId?: string | null;
        newThread?: boolean;
      } = {}
    ) => {
      const threadId = opts.threadId ?? opts.activeThreadId;
      if (!opts.newThread && !opts.allowEmpty && messages.length === 0) return;
      void saveTutorChapterChat(chapterId, {
        subject_name: subject,
        messages: messages.map(toApiMessage),
        thread_id: threadId ?? undefined,
        active_thread_id: opts.activeThreadId ?? threadId ?? undefined,
        new_thread: opts.newThread,
      }).then(() => {
        saveFailedRef.current = false;
        // ponytail: refresh learning overview cache so studio reflects recent chat progress
        void queryClient.invalidateQueries({ queryKey: LEARNING_OVERVIEW_KEY });
        void queryClient.invalidateQueries({ queryKey: ["learning", "chapter-topics"] });
      }).catch(() => {
        // Tell the student once per streak of failures — not on every turn.
        if (saveFailedRef.current) return;
        saveFailedRef.current = true;
        toast({
          title: "Couldn't save this chat",
          description: "Your answers are still here. We'll keep trying to save as you continue.",
        });
      });
    },
    [queryClient]
  );

  const applyTutorChatData = useCallback(
    (data: TutorChatApi) => {
      const fallbackTitle = chapterCtx?.chapterNames[0] || chapterCtx?.subject || "Chat";
      const { conversations: restored, activeId } = conversationsFromTutorChat(data, fallbackTitle);
      setConversations(restored);
      setActiveConversation(restored.find((c) => c.id === activeId) ?? restored[0] ?? null);
    },
    [chapterCtx?.chapterNames, chapterCtx?.subject]
  );

  useStudySession({
    enabled: Boolean(chapterCtx?.subject),
    subjectName: chapterCtx?.subject,
    chapterId: primaryChapterId != null && !Number.isNaN(primaryChapterId) ? primaryChapterId : null,
    chapterName: chapterCtx?.chapterNames[0] ?? null,
    mode: "ai_tutor",
    agentMode: chapterCtx?.agentMode ?? "free",
    topic: chapterCtx?.topic,
  });

  // Keep a snapshot for unmount flush — debounced saves are cancelled on navigate away.
  useEffect(() => {
    persistSnapshotRef.current = {
      chapterId: primaryChapterId != null && !Number.isNaN(primaryChapterId) ? primaryChapterId : null,
      subject: chapterCtx?.subject ?? "",
      threadId: activeConversation?.id ?? null,
      messages: activeConversation?.messages ?? [],
      hydrated: chatHydratedRef.current,
    };
  }, [activeConversation?.id, activeConversation?.messages, primaryChapterId, chapterCtx?.subject]);

  // Resume chat from where the student stopped (Continue / Recent Lessons / Resume).
  useEffect(() => {
    chatHydratedRef.current = false;
    chatHydratingRef.current = false;
    startGreetingHandledRef.current = false;
    if (primaryChapterId == null || Number.isNaN(primaryChapterId)) {
      return;
    }
    chatHydratingRef.current = true;
    let cancelled = false;
    void (async () => {
      try {
        const data = await getTutorChapterChat(primaryChapterId);
        if (cancelled || !chatHydratingRef.current) return;
        chatHydratedRef.current = true;
        skipNextPersistRef.current = true;
        applyTutorChatData(data);
        if ((data.messages?.length ?? 0) > 0 || (data.threads?.length ?? 0) > 0) {
          startGreetingHandledRef.current = true;
          if (hasGreetSearchParam()) stripGreetSearchParam();
        }
      } catch {
        // Allow greeting / new chat, but skipNextPersist so we never PUT [] over a good row.
        chatHydratedRef.current = true;
        skipNextPersistRef.current = true;
      } finally {
        chatHydratingRef.current = false;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [primaryChapterId, applyTutorChatData]);

  // Persist chat after each turn so resume reloads the same thread.
  useEffect(() => {
    if (
      primaryChapterId == null ||
      Number.isNaN(primaryChapterId) ||
      !chatHydratedRef.current ||
      isStreaming ||
      isLoading
    ) {
      return;
    }
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    const messages = activeConversation?.messages ?? [];
    const allowEmpty = allowEmptyPersistRef.current;
    if (!allowEmpty && messages.length === 0) return;
    allowEmptyPersistRef.current = false;
    const subject = chapterCtx?.subject ?? "";
    const threadId = activeConversation?.id ?? null;
    const handle = window.setTimeout(() => {
      persistChapterChat(primaryChapterId, messages, subject, {
        allowEmpty,
        threadId,
        activeThreadId: threadId,
      });
    }, 400);
    return () => window.clearTimeout(handle);
  }, [
    activeConversation?.id,
    activeConversation?.messages,
    primaryChapterId,
    chapterCtx?.subject,
    isStreaming,
    isLoading,
    persistChapterChat,
  ]);

  // Flush on leave / chapter switch — otherwise the 400ms debounce is cancelled and Resume is empty.
  useEffect(() => {
    return () => {
      const snap = persistSnapshotRef.current;
      if (snap.chapterId == null || !snap.hydrated || snap.messages.length === 0) return;
      persistChapterChat(snap.chapterId, snap.messages, snap.subject, {
        threadId: snap.threadId,
        activeThreadId: snap.threadId,
      });
    };
  }, [primaryChapterId, persistChapterChat]);

  const agentChrome =
    chapterCtx?.agentMode === "practice"
      ? {
          title: "Practice Problems",
          hint: "Stay in practice mode — problems from your textbook only.",
          banner: "bg-rose-50 dark:bg-rose-950/30 border-rose-200/60",
        }
      : chapterCtx?.agentMode === "explain"
        ? {
            title: "Explain a Topic",
            hint: "Structured explanations grounded in your chapter.",
            banner: "bg-amber-50 dark:bg-amber-950/30 border-amber-200/60",
          }
        : chapterCtx?.agentMode === "ask"
          ? {
              title: "Ask Anything",
              hint: "Ask questions — answers use your uploaded textbooks.",
              banner: "bg-sky-50 dark:bg-sky-950/30 border-sky-200/60",
            }
          : null;

  const handleMarkComplete = async (force = false) => {
    if (primaryChapterId == null || Number.isNaN(primaryChapterId)) return;
    if (!force) {
      try {
        const topics = await queryClient.fetchQuery({
          queryKey: chapterTopicsKey(primaryChapterId),
          queryFn: () => getChapterTopics(primaryChapterId),
          staleTime: 15_000,
        });
        if (topics.topics_left > 0) {
          setConfirmComplete({ left: topics.topics.filter((t) => !t.done).map((t) => t.title) });
          return;
        }
      } catch {
        // Topic list unavailable — fall through and mark complete as before.
      }
    }
    setConfirmComplete(null);
    setMarkingComplete(true);
    try {
      const ids = (chapterCtx?.chapterIds ?? [])
        .map((c) => Number(c))
        .filter((n) => Number.isFinite(n));
      await Promise.all((ids.length ? ids : [primaryChapterId]).map((id) => completeLearningChapter(id)));
      setChapterCompleted(true);
      void queryClient.invalidateQueries({ queryKey: LEARNING_OVERVIEW_KEY });
      void queryClient.invalidateQueries({ queryKey: ["learning", "chapter-topics"] });
      void queryClient.invalidateQueries({ queryKey: STUDENT_DASHBOARD_KEY });
    } catch (e) {
      toast({
        title: "Couldn't mark this chapter complete",
        description: studentFriendlyError(e, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setMarkingComplete(false);
    }
  };

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    // inline: "nearest" — never scroll horizontally (wide KaTeX / table content
    // used to shove the whole thread to the right and clip the bubble).
    messagesEndRef.current?.scrollIntoView({ behavior, block: "end", inline: "nearest" });
  }, []);

  const scrollLatestReplyIntoView = useCallback((behavior: ScrollBehavior = "smooth") => {
    // Pin the latest turn near the top so the student reads the answer first,
    // instead of landing at the bottom past a long interactive block.
    latestMessageRef.current?.scrollIntoView({
      behavior,
      block: "start",
      inline: "nearest",
    });
  }, []);

  useEffect(() => {
    const finishedStreaming = wasStreamingRef.current && !isStreaming;
    wasStreamingRef.current = isStreaming;

    if (isStreaming) {
      scrollToBottom("auto");
      return;
    }
    if (finishedStreaming) {
      requestAnimationFrame(() => scrollLatestReplyIntoView("smooth"));
      return;
    }
    scrollToBottom("smooth");
  }, [activeConversation?.messages, isStreaming, scrollToBottom, scrollLatestReplyIntoView]);

  useEffect(() => {
    if (!activeConversation?.messages?.length) {
      setActiveLab(null);
      return;
    }
    // Keep the dock aligned with the latest assistant turn (clear when it has no lab).
    const msgs = activeConversation.messages;
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      const m = msgs[i];
      if (m.role !== "assistant") continue;
      const hasLab = Boolean(m.mathLesson || m.scienceExperiment);
      if (!hasLab) setActiveLab(null);
      break;
    }
  }, [activeConversation?.id, activeConversation?.messages]);

  // Welcome message when arriving from Learning Studio → Start Learning (only if no saved chat).
  useEffect(() => {
    if (!chapterCtx || startGreetingHandledRef.current || !hasGreetSearchParam()) return;
    if (primaryChapterId != null && !chatHydratedRef.current) return;
    startGreetingHandledRef.current = true;
    stripGreetSearchParam();

    const greeting = buildStartLearningGreeting({
      fullName: user?.fullName,
      subject: chapterCtx.subject,
      chapterNames: chapterCtx.chapterNames,
      topic: chapterCtx.topic,
    });
    if (chapterCtx.topic && !input) {
      setInput(`Explain ${chapterCtx.topic} step-by-step`);
    }
    const welcomeMsg: Message = {
      id: `welcome-msg-${Date.now()}`,
      role: "assistant",
      content: greeting,
      timestamp: new Date(),
    };
    const conv: Conversation = {
      id: `welcome-${Date.now()}`,
      title: chapterCtx.subject,
      messages: [welcomeMsg],
    };
    setConversations((prev) => [conv, ...prev]);
    setActiveConversation(conv);
    if (primaryChapterId != null && !Number.isNaN(primaryChapterId)) {
      chatHydratedRef.current = true;
      persistChapterChat(primaryChapterId, [welcomeMsg], chapterCtx.subject, {
        threadId: conv.id,
        activeThreadId: conv.id,
      });
    }
  }, [chapterCtx, user?.fullName, primaryChapterId, persistChapterChat]);

  const createNewConversation = async () => {
    if (primaryChapterId != null && !Number.isNaN(primaryChapterId)) {
      try {
        const data = await saveTutorChapterChat(primaryChapterId, {
          subject_name: chapterCtx?.subject ?? "",
          messages: [],
          new_thread: true,
        });
        skipNextPersistRef.current = true;
        applyTutorChatData(data);
        inputRef.current?.focus();
        return;
      } catch {
        /* fall through to local-only new chat */
      }
    }
    const newConversation: Conversation = {
      id: Date.now().toString(),
      title: "New Chat",
      messages: [],
    };
    setConversations((prev) => [newConversation, ...prev]);
    setActiveConversation(newConversation);
    inputRef.current?.focus();
  };

  const handleFileUpload = async (file: File) => {
    console.log("handleFileUpload called with file:", file.name, file.type, file.size);
    
    if (file.type !== "application/pdf") {
      setUploadError(MSG.uploadPdfOnly);
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      console.log("Uploading file to:", `${API_URL}/upload`);
      await uploadPDF(file);
      console.log("Upload successful");
      setUploadedFile(file);
    } catch (error) {
      console.error("Upload error:", error);
      setUploadError(studentFriendlyError(error, MSG.uploadFailed));
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      console.log("File selected:", file.name, file.type);
      handleFileUpload(file);
    } else {
      console.log("No file selected");
    }
  };

  const removeUploadedFile = () => {
    setUploadedFile(null);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const sendMessage = async (
    content: string,
    // lessonReady: the tutor starts a prepared lesson by itself; no student message is shown.
    opts?: { overviewPart?: number; replyMode?: TutorReplyMode; lessonReady?: TopicLessonPayload },
  ): Promise<void> => {
    const trimmed = content.trim();
    const auto = !!opts?.lessonReady;
    const hasImage = !auto && Boolean(tutorImage.attached);
    if ((!trimmed && !hasImage) || isLoading || tutorImage.uploading) return;
    // The old chat is still loading: sent now, the question and its answer vanished when it arrived.
    if (chatHydratingRef.current) {
      if (sendWaitingRef.current) return;
      sendWaitingRef.current = true;
      for (let i = 0; i < 80 && chatHydratingRef.current; i++) await new Promise((r) => setTimeout(r, 100));
      chatHydratingRef.current = false; // after 8 s go on without it
      await new Promise((r) => setTimeout(r, 50)); // let the restored chat reach the next render
      sendWaitingRef.current = false;
      return sendMessageRef.current(content, opts);
    }
    setResumeHidden(true);

    let conversation = activeConversation;
    if (!conversation) {
      conversation = {
        id: Date.now().toString(),
        title: (trimmed || "Image question").slice(0, 30) + ((trimmed || "").length > 30 ? "..." : ""),
        messages: [],
      };
      setConversations((prev) => [conversation!, ...prev]);
      setActiveConversation(conversation);
    }

    let imageIds: string[] = [];
    try {
      if (!auto) imageIds = await ensureUploadedImageIds(tutorImage.attached, tutorImage.setUploading);
    } catch (e) {
      tutorImage.setAttachError(studentFriendlyError(e, "Could not upload the image. Please try again."));
      return;
    }

    const preview = !auto && tutorImage.attached?.file
      ? URL.createObjectURL(tutorImage.attached.file)
      : undefined;
    if (preview) previewUrlsRef.current.push(preview);
    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: trimmed || "Please help me with this image.",
      timestamp: new Date(),
      imagePreviewUrl: preview,
    };

    const updatedConversation = {
      ...conversation,
      messages: auto ? conversation.messages : [...conversation.messages, userMessage],
    };

    setActiveConversation(updatedConversation);
    setConversations((prev) =>
      prev.map((c) => (c.id === conversation!.id ? updatedConversation : c))
    );
    if (!auto) {
      setInput("");
      tutorImage.clear();
      if (inputRef.current) {
        inputRef.current.style.height = "auto";
      }
    }
    setIsLoading(true);
    setIsStreaming(true);
    setStreamStatus(chapterCtx ? STREAM_STATUS_TEXT.searching : null);
    requestAnimationFrame(() => scrollToBottom("smooth"));

    const assistantMessage: Message = {
      id: (Date.now() + 1).toString(),
      role: "assistant",
      content: "",
      timestamp: new Date(),
    };

    const conversationWithAssistant = {
      ...updatedConversation,
      messages: [...updatedConversation.messages, assistantMessage],
    };
    setActiveConversation(conversationWithAssistant);

    // The answer belongs to this chat and this message, whichever chat is open when it arrives.
    const patchReply = (change: (last: Message) => Partial<Message>) =>
      setActiveConversation((prev) => {
        const last = prev?.messages[prev.messages.length - 1];
        if (!prev || !last || prev.id !== conversation!.id || last.id !== assistantMessage.id) return prev;
        return { ...prev, messages: [...prev.messages.slice(0, -1), { ...last, ...change(last) }] };
      });

    const streamController = new AbortController();
    chatStreamAbortRef.current = streamController;
    try {
      let fullContent = "";
      let relatedImages: RelatedTextbookImage[] = [];
      let mathLesson: MathLesson | null = null;
      let scienceExperiment: ScienceExperiment | null = null;
      let continuePart: number | undefined;
      let continueParts: number | undefined;
      let answerMeta: AnswerMeta = {};

      const patchAssistant = (
        content: string,
        images?: RelatedTextbookImage[],
        lesson?: MathLesson | null,
        experiment?: ScienceExperiment | null,
      ) => {
        patchReply((last) => ({
          content,
          relatedImages: images ?? last.relatedImages,
          mathLesson: lesson !== undefined ? lesson : last.mathLesson,
          scienceExperiment: experiment !== undefined ? experiment : last.scienceExperiment,
        }));
      };

      // Topic lesson mode: "start topic 4" / "next topic" / "Explain <topic title>" teaches the
      // topic step by step; while it runs, messages are answers, commands or side questions.
      const lessonTurn =
        chapterCtx && trimmed && !imageIds.length && !opts?.overviewPart
          ? await textLessonTurn(trimmed, textLessonsRef.current[conversation.id], chapterCtx, {
              signal: streamController.signal,
              onPreparing: () => setStreamStatus("Preparing your step-by-step lesson…"),
              lastTutorText:
                [...conversation.messages].reverse().find((m) => m.role === "assistant" && !m.isError)?.content || "",
              mode: opts?.replyMode ?? replyMode,
              lessonReady: opts?.lessonReady,
              place: lessonPlace.read(),
              waiting: lessonBuildRef.current?.handle,
              startBuild: (topicIndex, topicTitle) =>
                beginLessonBuild(conversation!.id, chapterCtx, topicIndex, topicTitle),
            }).catch(() => null)
          : null;
      if (lessonTurn?.kind === "reply") {
        if (lessonTurn.lesson) textLessonsRef.current[conversation.id] = lessonTurn.lesson;
        else delete textLessonsRef.current[conversation.id];
        saveLessons();
        setLessonCardData(lessonTurn.card);
        lessonPlace.save(lessonTurn.card);
      } else if (lessonTurn?.lesson) {
        textLessonsRef.current[conversation.id] = lessonTurn.lesson;
        saveLessons();
        if (lessonTurn.kind === "chat") setLessonCardData(null);
      }

      // Progress + quick replies shown under this answer: the lesson step it teaches, or (after a
      // side question) a Side-question chip so the body is not mistaken for a new step.
      const messageLessonCard: LessonCardData | undefined =
        lessonTurn?.kind === "reply"
          ? (lessonTurn.card ?? undefined)
          : lessonTurn?.kind === "resume"
            ? lessonTurn.card
            : undefined;
      if (messageLessonCard) {
        patchReply(() => ({ lessonCard: messageLessonCard }));
      }

      if (lessonTurn?.kind === "reply") {
        fullContent = lessonTurn.text;
        relatedImages = lessonTurn.images;
        if (lessonTurn.scene) {
          // Checked step picture from the lesson plan: shown at once, no lookup.
          mathLesson = sceneMathLesson(lessonTurn.scene, chapterCtx?.classLevel || "", lessonTurn.card?.title || "") as unknown as MathLesson;
        } else if (lessonTurn.interactive && chapterCtx) {
          const panel = await resolveLessonInteractive(lessonTurn.interactive, chapterCtx, streamController.signal);
          if (panel?.mathLesson) mathLesson = panel.mathLesson;
          if (panel?.scienceExperiment) scienceExperiment = panel.scienceExperiment;
        }
        patchAssistant(fullContent, relatedImages, mathLesson, scienceExperiment);
      } else if (chapterCtx) {
        const history = buildConversationHistory(
          // The question itself is sent as `query`; repeating it here asked the tutor twice.
          updatedConversation.messages.filter((m) => m.id !== userMessage.id),
        );
        const streamed = await streamChapterChatMessage(
          ((lessonTurn?.kind === "resume" || lessonTurn?.kind === "chat") && lessonTurn.ask) || trimmed || "Please help me with this image.",
          chapterCtx,
          {
            onToken: (chunk) => {
              fullContent += chunk;
              patchAssistant(fullContent);
            },
            onImages: (images) => {
              relatedImages = images;
              patchAssistant(fullContent, images);
            },
            onCleanAnswer: (clean) => {
              if (!clean.trim()) return;
              fullContent = clean;
              patchAssistant(clean, relatedImages, mathLesson, scienceExperiment);
            },
            onMathLesson: (lesson, cleanAnswer) => {
              mathLesson = lesson;
              // Don't wipe a streamed answer with an empty clean_answer.
              if (cleanAnswer.trim()) {
                fullContent = cleanAnswer;
              }
              patchAssistant(fullContent, relatedImages, lesson, scienceExperiment);
            },
            onScienceExperiment: (experiment, cleanAnswer) => {
              scienceExperiment = experiment;
              if (cleanAnswer.trim()) {
                fullContent = cleanAnswer;
              }
              patchAssistant(fullContent, relatedImages, mathLesson, experiment);
            },
            onStatus: (stage) => setStreamStatus(STREAM_STATUS_TEXT[stage] ?? null),
            onDone: (state, more, meta) => {
              answerMeta = meta;
              patchReply(() => ({
                sources: meta.sources,
                grounded: meta.grounded,
                isError: meta.llm_failed || undefined,
                topicTag: meta.topic_tag ?? undefined,
              }));
              if (meta.truncated) {
                toast({
                  title: "This answer was cut short",
                  description: "Ask again, or ask about one part at a time to get the rest.",
                });
              }
              continuePart = more.overview_next_part ?? undefined;
              continueParts = more.overview_parts ?? undefined;
              if (continuePart) {
                patchReply(() => ({ continuePart, continueParts }));
              }
              const prev = tutorTurnStateRef.current[conversation!.id] ?? {};
              tutorTurnStateRef.current[conversation!.id] = {
                quiz_state: state.quiz_state ?? null,
                prefers_short: state.prefers_short ?? prev.prefers_short,
                explained_points: state.explained_points ?? prev.explained_points,
              };
              saveTurnState();
            },
          },
          history,
          imageIds,
          { ...tutorTurnStateRef.current[conversation!.id], overview_part: opts?.overviewPart },
          streamController.signal,
          lessonTurn?.kind === "resume" ? lessonTurn.lessonContext : undefined,
        );
        if (streamed.trim()) {
          fullContent = streamed;
        }
        if (!fullContent.trim()) {
          fullContent = streamController.signal.aborted ? STOPPED_TEXT : MSG.tutorError;
          answerMeta = { ...answerMeta, llm_failed: true };
          patchAssistant(fullContent);
        } else if (lessonTurn?.kind === "resume" && lessonTurn.text) {
          // Side question answered: back to the lesson question.
          fullContent = `${dropClosingQuestion(fullContent)}\n\n**${lessonTurn.text}**`;
          patchAssistant(fullContent, relatedImages, mathLesson, scienceExperiment);
        }
        // No second "images only" request here: the stream's final related_images
        // already reflects the server's answer-aware pick, including "no figure fits".
      } else {
        fullContent = await sendChatMessage(content, streamController.signal);
        patchAssistant(fullContent);
      }

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === conversation!.id) {
            const messages = [...conversationWithAssistant.messages];
            messages[messages.length - 1] = {
              ...messages[messages.length - 1],
              content: fullContent,
              relatedImages,
              mathLesson,
              scienceExperiment,
              continuePart,
              continueParts,
              sources: answerMeta.sources,
              grounded: answerMeta.grounded,
              isError: answerMeta.llm_failed || undefined,
              topicTag: answerMeta.topic_tag ?? undefined,
              checked: answerMeta.checked || undefined,
              lessonCard: messageLessonCard,
            };
            return { ...c, messages };
          }
          return c;
        })
      );

      if (primaryChapterId != null && !Number.isNaN(primaryChapterId)) {
        chatHydratedRef.current = true;
        const finalMessages: Message[] = [
          ...updatedConversation.messages,
          {
            ...assistantMessage,
            content: fullContent,
            relatedImages,
            mathLesson: mathLesson ?? undefined,
            scienceExperiment: scienceExperiment ?? undefined,
            continuePart,
            continueParts,
            sources: answerMeta.sources,
            grounded: answerMeta.grounded,
            isError: answerMeta.llm_failed || undefined,
            topicTag: answerMeta.topic_tag ?? undefined,
            checked: answerMeta.checked || undefined,
            lessonCard: messageLessonCard,
          },
        ];
        // Left this chat and came back while the answer was being written: show it now.
        setActiveConversation((prev) =>
          prev?.id === conversation!.id && prev.messages.length < finalMessages.length
            ? { ...prev, messages: finalMessages }
            : prev,
        );
        persistChapterChat(primaryChapterId, finalMessages, chapterCtx?.subject ?? "", {
          threadId: conversation.id,
          activeThreadId: conversation.id,
        });
        // Topic progress is saved in the background; refresh the checklist / "Now:" once it lands.
        const chapterForRefresh = primaryChapterId;
        window.setTimeout(
          () => void queryClient.invalidateQueries({ queryKey: chapterTopicsKey(chapterForRefresh) }),
          2500,
        );
      }
    } catch (error) {
      const stopped = streamController.signal.aborted;
      if (!stopped) console.error("Chat error:", error);
      patchReply((last) => {
        // Whatever was already written stays; the student was reading it.
        const partial = last.content.trim();
        const problem = stopped ? STOPPED_TEXT : (knownStudentMessage(error) ?? MSG.tutorError);
        return {
          content: !partial ? problem : stopped ? partial : `${partial}\n\n*${problem}*`,
          isError: !stopped || !partial,
        };
      });
    } finally {
      if (chatStreamAbortRef.current === streamController) chatStreamAbortRef.current = null;
      setIsLoading(false);
      setIsStreaming(false);
    }
  };

  // Latest render's values, for the background build that outlives the message which started it.
  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;
  const quietRef = useRef(true);
  quietRef.current = !isLoading && !input.trim() && !tutorImage.attached && !tutorImage.uploading;

  function beginLessonBuild(conversationId: string, scope: LessonScope, topicIndex: number, topicTitle: string) {
    lessonBuildRef.current?.handle.stop();
    const handle = startLessonBuild({
      post: postJson,
      scope: scopeBody(scope),
      topicIndex,
      topicTitle,
      onChange: (card) => {
        // stop() of a replaced build must not clear the new build's card.
        if (lessonBuildRef.current && lessonBuildRef.current.handle !== handle) return;
        if (!card || card.status === "failed") lessonBuildRef.current = null;
        // Failed: the chat has already taught the topic, so there is nothing to report.
        setLessonBuild(card?.status === "failed" ? null : card);
      },
      onReady: (ready) => {
        lessonBuildRef.current = null;
        setLessonBuild(null);
        void sendMessageRef.current(`Start topic ${topicIndex + 1}`, { lessonReady: ready, replyMode: "lesson" });
      },
      isQuiet: () => quietRef.current,
      // The chat is already teaching this topic: the card offers the lesson, it never cuts in.
      isElsewhere: () => true,
    });
    lessonBuildRef.current = { conversationId, handle };
    return handle;
  }

  // The card appears under the last message: bring it into view.
  const lessonBuildStatus = lessonBuild?.status;
  useEffect(() => {
    if (lessonBuildStatus) requestAnimationFrame(() => scrollToBottom("smooth"));
  }, [lessonBuildStatus]);

  /**
   * Normal reply pauses the running lesson (its progress is kept); switching back to
   * Topic lesson continues it where the student stopped.
   */
  const changeReplyMode = (mode: TutorReplyMode) => {
    if (mode === replyMode) return;
    setReplyMode(mode);
    if (mode === "normal") stopLessonBuild();
    const id = activeConversation?.id;
    const lesson = id ? textLessonsRef.current[id] : undefined;
    if (!id || !lesson || lesson.phase === "done") return;
    if (mode === "normal" && !lesson.paused) {
      textLessonsRef.current[id] = { ...lesson, paused: true };
      saveLessons();
      setLessonCardData(null);
    } else if (mode === "lesson" && lesson.paused) {
      // "continue topic N" resumes the paused lesson (lib/text-lesson.ts). replyMode is
      // still "normal" in this render, so the mode is passed explicitly.
      void sendMessage(`Continue topic ${lesson.topicIndex + 1}`, { replyMode: "lesson" });
    }
  };

  const handleQuickAction = (prompt: string) => {
    sendMessage(prompt);
  };

  const deleteConversation = (id: string) => {
    if (primaryChapterId != null && !Number.isNaN(primaryChapterId)) {
      void saveTutorChapterChat(primaryChapterId, {
        subject_name: chapterCtx?.subject ?? "",
        messages: [],
        delete_thread_id: id,
      }).catch(() => {
        toast({ title: "Couldn't delete that chat", description: "Please try again." });
      });
    }
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (activeConversation?.id === id) {
        const replacement = next[0] ?? null;
        skipNextPersistRef.current = true;
        setActiveConversation(replacement);
      }
      return next;
    });
  };

  const renameConversation = (conv: Conversation) => {
    const title = window.prompt("Rename this chat", conv.title)?.trim();
    if (!title || title === conv.title) return;
    setConversations((prev) => prev.map((c) => (c.id === conv.id ? { ...c, title } : c)));
    setActiveConversation((prev) => (prev && prev.id === conv.id ? { ...prev, title } : prev));
    if (primaryChapterId != null && !Number.isNaN(primaryChapterId)) {
      void saveTutorChapterChat(primaryChapterId, {
        subject_name: chapterCtx?.subject ?? "",
        messages: [],
        rename_thread_id: conv.id,
        rename_title: title.slice(0, 80),
      }).catch(() => toast({ title: "Couldn't rename that chat" }));
    }
  };

  const [historyQuery, setHistoryQuery] = useState("");
  const visibleConversations = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [conversations, historyQuery]);

  const stopChatVoicePlayback = () => {
    chatVoiceAbortRef.current?.abort();
    chatVoiceAbortRef.current = null;
    chatVoicePlayerRef.current?.stop();
    chatVoicePlayerRef.current = null;
    if (audioRef.current) {
      try {
        audioRef.current.pause();
      } catch {
        /* ignore */
      }
      audioRef.current = null;
    }
    setIsVoicePlaying(false);
    setIsVoiceLoading(false);
  };

  const bindVoiceElement = (el: HTMLAudioElement) => {
    el.onplay = () => {
      setIsVoiceLoading(false);
      setIsVoicePlaying(true);
    };
    el.onended = () => {
      setIsVoicePlaying(false);
      setIsVoiceLoading(false);
      audioRef.current = null;
    };
  };

  // Stream MP3 from /chat-voice; optionally play while buffering for cache replay.
  const fetchVoiceForMessage = async (message: Message, opts?: { play?: boolean }) => {
    if (!message.content.trim()) return;

    stopChatVoicePlayback();
    const controller = new AbortController();
    chatVoiceAbortRef.current = controller;
    const t0 = performance.now();

    try {
      setIsVoiceLoading(true);
      setVoiceError(null);

      const voiceToken = useAuthStore.getState().token;
      const response = await fetch(`${VOICE_URL}/chat-voice`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(voiceToken ? { Authorization: `Bearer ${voiceToken}` } : {}),
        },
        body: JSON.stringify({ message: message.content }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(studentFriendlyApiError(errorText, response.status, MSG.voiceError));
      }
      if (!response.body) {
        throw new Error(MSG.streamFailed);
      }

      const shouldPlay = Boolean(opts?.play);
      let player: Mp3StreamPlayer | null = null;
      if (shouldPlay) {
        player = new Mp3StreamPlayer();
        player.resetTurnClock();
        chatVoicePlayerRef.current = player;
        await player.ready();
        audioRef.current = player.element;
        bindVoiceElement(player.element);
      }

      const chunks: ArrayBuffer[] = [];
      const reader = response.body.getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (controller.signal.aborted) break;
        const ab = value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
        chunks.push(ab);
        if (shouldPlay && player) {
          player.enqueue(ab);
        }
      }

      if (controller.signal.aborted) return;

      console.debug(
        "[chat-voice] stream complete",
        `${(performance.now() - t0).toFixed(0)}ms`,
        `chunks=${chunks.length}`,
      );

      const blob = new Blob(chunks, { type: "audio/mpeg" });
      if (lastVoiceUrl.current) {
        URL.revokeObjectURL(lastVoiceUrl.current);
      }
      lastVoiceUrl.current = URL.createObjectURL(blob);
      lastVoicedMessageId.current = message.id;

      if (shouldPlay && player) {
        // MSE keeps the element open until the stream is closed, so "ended" never
        // fires and the button would stay on Stop after the answer finishes.
        player.signalNoMoreChunks();
        await player.waitForPlaybackEnd(10 * 60_000);
        if (chatVoicePlayerRef.current === player) {
          player.stop();
          chatVoicePlayerRef.current = null;
          audioRef.current = null;
          setIsVoicePlaying(false);
          setIsVoiceLoading(false);
        }
      } else if (!shouldPlay) {
        setIsVoiceLoading(false);
      }
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      console.error("Voice error:", error);
      setVoiceError(studentFriendlyError(error, MSG.voiceError));
      chatVoicePlayerRef.current?.stop();
      chatVoicePlayerRef.current = null;
      audioRef.current = null;
      setIsVoicePlaying(false);
      setIsVoiceLoading(false);
    } finally {
      if (chatVoiceAbortRef.current === controller) {
        chatVoiceAbortRef.current = null;
      }
    }
  };

  const handleVoiceButtonClick = () => {
    if (isVoicePlaying || isVoiceLoading) {
      stopChatVoicePlayback();
      return;
    }
    void handlePlayLastAssistantMessage();
  };

  const handlePlayLastAssistantMessage = async () => {
    if (!activeConversation || activeConversation.messages.length === 0) return;

    const lastAssistantMessage = [...activeConversation.messages]
      .reverse()
      .find((m) => m.role === "assistant" && m.content.trim().length > 0);

    if (!lastAssistantMessage) return;

    // If we already have cached audio for this message, just play it
    if (
      lastVoicedMessageId.current === lastAssistantMessage.id &&
      lastVoiceUrl.current
    ) {
      try {
        setIsVoiceLoading(true);
        setVoiceError(null);

        stopChatVoicePlayback();

        const audio = new Audio(lastVoiceUrl.current);
        audioRef.current = audio;
        bindVoiceElement(audio);
        await audio.play();
        return;
      } catch (error) {
        console.error("Voice play error:", error);
        setVoiceError(studentFriendlyError(error, MSG.voiceError));
        setIsVoiceLoading(false);
        // fall through to refetch below
      }
    }

    // Otherwise fetch (and play) now as a fallback
    await fetchVoiceForMessage(lastAssistantMessage, { play: true });
  };

  // No background read-aloud for every answer: it spent TTS on answers nobody played and
  // marked a message as "cached" before its audio existed (Listen then replayed the previous
  // answer). Listen now streams the exact message on demand and caches it once complete.

  const primaryChapterName =
    chapterCtx?.chapterNames[0] ||
    (chapterCtx?.chapterIds.length ? `Chapter ${chapterCtx.chapterIds.length}` : "Chapter");

  /** Keep the thumbs rating with the message (saved with the chat, so it survives a reload). */
  const rateMessage = (messageId: string, rating: "up" | "down") => {
    if (!activeConversation) return;
    const messages = activeConversation.messages.map((m) =>
      m.id === messageId ? { ...m, rating } : m,
    );
    const conv = { ...activeConversation, messages };
    setActiveConversation(conv);
    setConversations((prev) => prev.map((c) => (c.id === conv.id ? conv : c)));
    if (primaryChapterId != null && !Number.isNaN(primaryChapterId)) {
      persistChapterChat(primaryChapterId, messages, chapterCtx?.subject ?? "", {
        threadId: conv.id,
        activeThreadId: conv.id,
      });
    }
  };

  const selectConversation = (conv: Conversation) => {
    setActiveConversation(conv);
    if (primaryChapterId != null && !Number.isNaN(primaryChapterId)) {
      persistChapterChat(primaryChapterId, conv.messages, chapterCtx?.subject ?? "", {
        threadId: conv.id,
        activeThreadId: conv.id,
      });
    }
  };


  // Where the student stopped + Continue / Revise / Start over (hidden once they send something).
  const resumeCard =
    chapterCtx && primaryChapterId != null && !Number.isNaN(primaryChapterId) && !resumeHidden && !isLoading ? (
      <ChapterResumeCard
        chapterId={primaryChapterId}
        className="mx-auto w-full max-w-[42rem]"
        onSend={(text) => void sendMessage(text)}
        onOpenTopics={() => setTopicsOpen(true)}
        onDismiss={() => setResumeHidden(true)}
      />
    ) : null;
  return (
    <div className="chat-fit flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      {/* Chat header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-background px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          {chapterCtx && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() =>
                setLocation(
                  chapterSelectionPath(
                    chapterCtx.subjectId,
                    new URLSearchParams(window.location.search).get("from") === "my-learning"
                      ? { from: "my-learning" }
                      : undefined,
                  ),
                )
              }
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          )}
          <div className="min-w-0 flex-1">
            {chapterCtx ? (
              <>
                <p className="truncate text-sm font-semibold text-foreground sm:hidden">
                  {primaryChapterName}
                </p>
                <p className="hidden truncate text-sm font-semibold text-foreground sm:block sm:text-base">
                  <span>{chapterCtx.subject}</span>
                  <ChevronRight className="mx-1 inline h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-muted-foreground">{primaryChapterName}</span>
                </p>
                {primaryChapterId != null && !Number.isNaN(primaryChapterId) ? (
                  <CurrentTopicLine
                    chapterId={primaryChapterId}
                    activeTopicTitle={lessonCardData?.topicTitle}
                  />
                ) : null}
              </>
            ) : (
              <p className="text-sm font-semibold text-foreground sm:text-base">Learn Mastro</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          {chapterCtx && primaryChapterId != null && !Number.isNaN(primaryChapterId) && (
            <ChapterTopicsPopover
              chapterId={primaryChapterId}
              open={topicsOpen}
              onOpenChange={setTopicsOpen}
              onPickTopic={(title, mode) => setInput(topicPickPrompt(title, mode))}
            />
          )}
          {chapterCtx && (
            <ReplyModeToggle value={replyMode} onChange={changeReplyMode} disabled={isLoading} />
          )}
          {chapterCtx && primaryChapterId != null && !Number.isNaN(primaryChapterId) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
              disabled={markingComplete || chapterCompleted}
              onClick={() => void handleMarkComplete()}
              aria-label={chapterCompleted ? "Chapter completed" : "Mark chapter complete"}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {chapterCompleted ? "Completed" : markingComplete ? "Saving…" : "Mark complete"}
              </span>
            </Button>
          )}
          <AlertDialog
            open={confirmComplete != null}
            onOpenChange={(open) => {
              if (!open) setConfirmComplete(null);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {confirmComplete?.left.length ?? 0} topic
                  {(confirmComplete?.left.length ?? 0) === 1 ? " is" : "s are"} still left
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>You haven't covered these yet:</p>
                    <ul className="list-disc space-y-0.5 pl-5">
                      {(confirmComplete?.left ?? []).slice(0, 8).map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                    <p>Mark the chapter complete anyway?</p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep learning</AlertDialogCancel>
                <AlertDialogAction onClick={() => void handleMarkComplete(true)}>
                  Mark complete anyway
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button
            className="h-8 shrink-0 gap-1.5 bg-gradient-brand px-2.5 sm:h-9 sm:px-4"
            onClick={() => void createNewConversation()}
            data-testid="button-new-chat"
            aria-label="New chat"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden text-sm sm:inline">New Chat</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 shrink-0"
                title="Chat history"
                data-testid="button-chat-history"
              >
                <History className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel>Chat History</DropdownMenuLabel>
              {conversations.length > 3 ? (
                <div className="px-2 pb-1">
                  <input
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                    placeholder="Search your chats…"
                    aria-label="Search chats"
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
                    data-testid="input-search-chats"
                  />
                </div>
              ) : null}
              <DropdownMenuSeparator />
              {visibleConversations.length === 0 ? (
                <div className="px-2 py-4 text-center text-sm text-muted-foreground">
                  {conversations.length === 0 ? "No conversations yet" : "No chats match"}
                </div>
              ) : (
                visibleConversations.map((conv) => (
                  <DropdownMenuItem
                    key={conv.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2",
                      activeConversation?.id === conv.id && "bg-primary/10 text-primary"
                    )}
                    onClick={() => selectConversation(conv)}
                    data-testid={`conversation-${conv.id}`}
                  >
                    <MessageSquare className="h-4 w-4 shrink-0" />
                    <span className="flex-1 truncate">{conv.title}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        renameConversation(conv);
                      }}
                      className="rounded p-1 hover:bg-muted"
                      aria-label={`Rename conversation: ${conv.title}`}
                      data-testid={`button-rename-conversation-${conv.id}`}
                    >
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteConversation(conv.id);
                      }}
                      className="rounded p-1 hover:bg-destructive/10"
                      aria-label={`Delete conversation: ${conv.title}`}
                      data-testid={`button-delete-conversation-${conv.id}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </button>
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {agentChrome && (
        <div className={cn("shrink-0 border-b px-4 py-2", agentChrome.banner)}>
          <p className="text-sm font-semibold text-foreground">{agentChrome.title}</p>
          <p className="text-xs text-muted-foreground">{agentChrome.hint}</p>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {!activeConversation || activeConversation.messages.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-4 sm:p-6">
            <div className="max-w-xl w-full text-center space-y-4 sm:space-y-6">
              <div className="mx-auto flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent">
                <Bot className="h-8 w-8 sm:h-10 sm:w-10 text-white" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-semibold mb-2">
                  {agentChrome?.title ??
                    (chapterCtx ? `${chapterCtx.subject} Tutor` : "AI Virtual Tutor")}
                </h2>
                <p className="text-sm sm:text-base text-muted-foreground">
                  {agentChrome?.hint ??
                    (chapterCtx
                      ? buildStartLearningGreeting({
                          fullName: user?.fullName,
                          subject: chapterCtx.subject,
                          chapterNames: chapterCtx.chapterNames,
                        })
                      : `Hello${user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}! I'm Learn Mastro. Ask me anything about your studies.`)}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Sparkles className="h-4 w-4 text-accent" />
                <span>Powered by Learn Mastro</span>
              </div>
              {resumeCard ? <div className="text-left">{resumeCard}</div> : null}
             
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
            <div className="mx-auto w-full min-w-0 max-w-5xl space-y-4 px-3 pb-4 pt-3 sm:space-y-6 sm:px-3 sm:pb-6">
              {activeConversation.messages.map((message, messageIndex) => (
                <div
                  key={message.id}
                  ref={
                    messageIndex === activeConversation.messages.length - 1
                      ? latestMessageRef
                      : undefined
                  }
                  className={cn(
                    "flex w-full max-w-full items-start gap-2 sm:gap-3 min-w-0",
                    message.role === "user" ? "justify-end" : "justify-start",
                    messageIndex === activeConversation.messages.length - 1 && "scroll-mt-3",
                  )}
                >
                  {message.role === "assistant" && (
                    <Avatar className="h-7 w-7 sm:h-8 sm:w-8 flex-shrink-0 mt-0.5">
                      <AvatarFallback className="bg-gradient-to-br from-primary to-accent text-white">
                        <Bot className="h-3 w-3 sm:h-4 sm:w-4" />
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div
                    className={cn(
                      "min-w-0 max-w-full",
                      message.role === "user"
                        ? "max-w-[85%] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3.5 bg-primary text-primary-foreground lg:max-w-[min(92%,36rem)]"
                        : cn(
                            "w-full flex-1",
                            (message.relatedImages?.length ?? 0) > 0 ||
                              message.mathLesson ||
                              message.scienceExperiment
                              ? "sm:max-w-full"
                              : "sm:max-w-[42rem]",
                          ),
                    )}
                    data-testid={`message-${message.id}`}
                  >
                    {message.role === "assistant" &&
                    isStreaming &&
                    streamStatus &&
                    !message.content &&
                    message.id ===
                      activeConversation.messages[activeConversation.messages.length - 1].id ? (
                      <p
                        className="text-sm text-muted-foreground mb-1 rounded-2xl px-3.5 py-2.5 border border-primary/25 bg-[hsl(var(--ai-purple-light))]"
                        role="status"
                      >
                        {streamStatus}
                      </p>
                    ) : null}
                    {message.role === "assistant" && message.topicTag ? (
                      <p className="mb-1 flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
                        <MapPin className="h-3 w-3 shrink-0 text-primary" />
                        <span className="truncate">Topic: {topicPointerLabel(message.topicTag)}</span>
                      </p>
                    ) : null}
                    {message.role === "assistant" ? (
                      <AssistantMessageContent
                        content={message.channel === "voice" ? voiceTextForDisplay(message.content) : message.content}
                        relatedImages={message.relatedImages}
                        mathLesson={message.mathLesson}
                        scienceExperiment={message.scienceExperiment}
                        token={token}
                        messageId={message.id}
                        labPlacement="dock"
                        activeLabKey={activeLab?.key ?? null}
                        onOpenLab={setActiveLab}
                        glossaryTerms={
                          message.lessonCard?.phase === "check" &&
                          !message.lessonCard.sideQuestion &&
                          message.lessonCard.hardTerms?.length
                            ? message.lessonCard.hardTerms
                            : undefined
                        }
                        bodyClassName="rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3.5 border border-primary/25 bg-[hsl(var(--ai-purple-light))] text-foreground shadow-sm w-full min-w-0 max-w-full overflow-x-hidden break-words"
                        isStreaming={
                          isStreaming &&
                          message.id ===
                            activeConversation.messages[activeConversation.messages.length - 1].id
                        }
                        imagesRetrieving={
                          Boolean(
                            chapterCtx &&
                              isStreaming &&
                              message.id ===
                                activeConversation.messages[activeConversation.messages.length - 1]
                                  .id &&
                              (message.relatedImages?.length ?? 0) === 0,
                          )
                        }
                        imagesRetrievingHint={
                          chapterCtx?.chapterNames?.[0]
                            ? `Looking up figures from ${chapterCtx.chapterNames[0]}…`
                            : undefined
                        }
                      />
                    ) : null}
                    {message.role === "assistant" && message.lessonCard && message.content.trim() ? (
                      <LessonProgress
                        card={message.lessonCard}
                        showActions={false}
                        disabled={isLoading}
                        onSay={(text) => void sendMessage(text)}
                      />
                    ) : null}
                    {message.role === "assistant" &&
                    !message.isError &&
                    message.content.trim() &&
                    message.grounded === false ? (
                      <p
                        className="mt-2 text-xs text-amber-700 dark:text-amber-400"
                        data-testid="answer-not-in-chapter"
                      >
                        Not found in your chapter — this is a general explanation.
                      </p>
                    ) : null}
                    {(() => {
                      const isLatest =
                        message.id ===
                        activeConversation.messages[activeConversation.messages.length - 1].id;
                      const hasFooter =
                        message.role === "assistant" &&
                        !message.isError &&
                        !!message.content.trim() &&
                        messageIndex > 0 &&
                        !(isStreaming && isLatest);
                      // Read aloud / Explain / Give / Summarize on the latest answer, on the
                      // same row as the thumbs (buttons left, thumbs right).
                      const actionRow =
                        message.role === "assistant" && !isStreaming && isLatest && !lessonBuild ? (
                    <div className="flex flex-wrap items-center justify-start gap-2" data-testid="answer-actions">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 sm:h-8 text-xs"
                        onClick={handleVoiceButtonClick}
                        disabled={isVoiceLoading && !isVoicePlaying}
                        title={
                          isVoicePlaying
                            ? "Stop audio"
                            : isVoiceLoading
                              ? "Loading audio…"
                              : "Play last answer as audio"
                        }
                        data-testid="button-play-voice"
                      >
                        {isVoicePlaying ? (
                          <Square className="h-3 w-3 fill-current" />
                        ) : isVoiceLoading ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                      </Button>
                      {quickActions.map((action, i) => (
                        <Button
                          key={i}
                          variant="outline"
                          size="sm"
                          className="h-7 sm:h-8 shrink-0 whitespace-nowrap text-xs"
                          onClick={() => handleQuickAction(action.prompt)}
                          disabled={isLoading}
                          data-testid={`quick-action-${i}`}
                        >
                          <action.icon className="mr-1 h-3 w-3 shrink-0" />
                          {action.label}
                        </Button>
                      ))}
                    </div>
                        ) : null;
                      return (
                        <>
                          {hasFooter ? (
                      <AnswerFooter
                        leading={actionRow}
                        checked={message.checked}
                        rating={message.rating}
                        question={(() => {
                          for (let i = messageIndex - 1; i >= 0; i--) {
                            const prev = activeConversation.messages[i];
                            if (prev.role === "user") return prev.content;
                          }
                          return "";
                        })()}
                        answer={message.content}
                        previousAnswer={(() => {
                          for (let i = messageIndex - 1; i >= 0; i--) {
                            const prev = activeConversation.messages[i];
                            if (prev.role === "assistant" && !prev.isError) return prev.content;
                          }
                          return "";
                        })()}
                        subject={chapterCtx?.subject}
                        classLevel={chapterCtx?.classLevel}
                        chapter={chapterCtx?.chapterNames?.[0]}
                        onRated={(rating) => rateMessage(message.id, rating)}
                      />
                          ) : actionRow ? (
                            <div className="mt-2">{actionRow}</div>
                          ) : null}
                          {actionRow && voiceError ? (
                            <div className="mt-1 text-xs text-destructive">{voiceError}</div>
                          ) : null}
                        </>
                      );
                    })()}
                    {message.role === "assistant" &&
                    message.continuePart &&
                    !isLoading &&
                    message.id ===
                      activeConversation.messages[activeConversation.messages.length - 1].id ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-3"
                        data-testid="button-continue-chapter"
                        onClick={() =>
                          sendMessage(
                            `Continue the chapter (part ${message.continuePart}${
                              message.continueParts ? ` of ${message.continueParts}` : ""
                            })`,
                            { overviewPart: message.continuePart },
                          )
                        }
                      >
                        Continue (part {message.continuePart}
                        {message.continueParts ? ` of ${message.continueParts}` : ""})
                      </Button>
                    ) : null}
                    {message.role === "assistant" ? null : (
                      <div className="space-y-2">
                        {message.imagePreviewUrl ? (
                          <img
                            src={message.imagePreviewUrl}
                            alt="Attached"
                            className="max-h-48 max-w-full rounded-lg object-contain bg-black/10"
                          />
                        ) : null}
                        {message.content ? (
                          <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
                        ) : null}
                      </div>
                    )}
                  </div>
                  {message.role === "user" && (
                    <Avatar className="h-7 w-7 sm:h-8 sm:w-8 flex-shrink-0 mt-0.5">
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs sm:text-sm">
                        {user?.fullName?.charAt(0) || "U"}
                      </AvatarFallback>
                    </Avatar>
                  )}
                </div>
              ))}
              {lessonBuild && activeConversation ? (
                <div className="pl-9 sm:pl-11">
                  <LessonPreparing
                    build={lessonBuild}
                    taughtMeanwhile
                    disabled={isLoading}
                    onSay={(text) => void sendMessage(text)}
                  />
                </div>
              ) : null}
              {resumeCard}
            </div>
            <div ref={messagesEndRef} className="h-px shrink-0" aria-hidden />
          </div>
        )}

        <div className="shrink-0 border-t bg-background px-3 py-3 sm:px-3 relative z-20">
          {/* Lesson actions above the composer so sticky header / input never intercept taps. */}
          {lessonCardData && !lessonCardData.sideQuestion ? (
            <div
              className="mx-auto mb-2 flex w-full max-w-5xl flex-wrap gap-1.5"
              data-testid="lesson-composer-actions"
            >
              {LESSON_ACTIONS.filter((a) => a.phases.includes(lessonCardData.phase)).map((a) => (
                <Button
                  key={a.label}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isLoading}
                  className="h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-xs"
                  onClick={() => void sendMessage(a.say)}
                >
                  {a.label}
                </Button>
              ))}
            </div>
          ) : null}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="mx-auto w-full max-w-5xl space-y-2"
          >
            {/* Uploaded file display */}
            {uploadedFile && (
              <div className="flex items-center gap-2 p-2 bg-muted rounded-md">
                <FileText className="h-4 w-4 text-primary" />
                <span className="text-sm flex-1 truncate">{uploadedFile.name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={removeUploadedFile}
                  className="h-6 w-6 p-0"
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            )}
            
            {/* Upload error display */}
            {(uploadError || tutorImage.attachError) && (
              <div className="text-sm text-destructive p-2 bg-destructive/10 rounded-md">
                {tutorImage.attachError || uploadError}
              </div>
            )}

            <div className="flex gap-2 items-end">
              {chapterCtx ? (
                <ImageAttachControl
                  disabled={isLoading || isUploading || tutorImage.uploading}
                  attached={tutorImage.attached}
                  onChange={tutorImage.setAttached}
                  onError={(msg) => tutorImage.setAttachError(msg)}
                />
              ) : (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                    id="pdf-upload"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={isUploading || isLoading}
                    className="flex-shrink-0"
                    title="Upload PDF"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (fileInputRef.current && !isUploading && !isLoading) {
                        fileInputRef.current.click();
                      }
                    }}
                  >
                    {isUploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                  </Button>
                </>
              )}
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if ((input.trim() || tutorImage.attached) && !isLoading) {
                      sendMessage(input);
                    }
                  }
                }}
                placeholder={
                  chapterCtx
                    ? "Ask a question or attach an image…"
                    : "Ask me anything..."
                }
                rows={1}
                className="flex-1 min-h-[44px] max-h-32 resize-none py-2.5 text-base leading-relaxed"
                data-testid="input-chat-message"
              />
              {isStreaming && chatStreamAbortRef.current ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => chatStreamAbortRef.current?.abort()}
                  className="flex-shrink-0"
                  aria-label="Stop answer"
                  title="Stop answer"
                  data-testid="button-stop-answer"
                >
                  <Square className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={
                    (!input.trim() && !tutorImage.attached) ||
                    isLoading ||
                    tutorImage.uploading
                  }
                  className="flex-shrink-0"
                  data-testid="button-send-message"
                >
                  {isLoading || tutorImage.uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              )}
            </div>
          </form>
        </div>
        </div>
        {activeLab ? (
          <TutorLabDock
            lab={activeLab}
            onClose={() => setActiveLab(null)}
            mobileFullscreen
          />
        ) : null}
      </div>
    </div>
  );
}
