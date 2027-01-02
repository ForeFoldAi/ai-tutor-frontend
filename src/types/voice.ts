import type { MathLesson } from "@/types/math-lesson";
import type { ScienceExperiment } from "@/types/science-experiment";
import type { RelatedTextbookImage } from "@/components/assistant-message-content";

export type VoiceState =
  | "IDLE"
  | "CONNECTING"
  | "LISTENING"
  | "PROCESSING"
  | "THINKING"
  | "SPEAKING"
  | "INTERRUPTED"
  | "ERROR"
  | "ENDED";

export type VoiceEventType =
  | "student_started_speaking"
  | "student_stopped_speaking"
  | "ai_started_processing"
  | "ai_stopped_processing"
  | "ai_started_speaking"
  | "ai_stopped_speaking"
  | "ai_interrupted"
  | "question_generated"
  | "answer_evaluated"
  | "voice_error"
  | "session_started"
  | "session_ended"
  | "session_ready"
  | "sdp_answer"
  | "ice"
  | "transcript"
  | "turn_cancelled"
  | "turn_replaced";

export type TranscriptLine = {
  role: "user" | "assistant";
  text: string;
  turnId: number;
  action?: string;
  /** User line emitted before runTurn completes; cleared on commit or cancel. */
  pending?: boolean;
  /** Textbook figures for this assistant answer — kept with the line, never cleared by later turns. */
  images?: RelatedTextbookImage[];
  /** Interactive explanation for this answer (same payloads as text chat). */
  mathLesson?: MathLesson;
  scienceExperiment?: ScienceExperiment;
  /** Laid-out maths answer (Formula / Given / Working); later plain spoken text never replaces it. */
  formatted?: boolean;
  /** Local object URL for a student upload shown in the chat bubble (Ask Learn Mastro voice). */
  userImageUrl?: string;
};

export type VoiceScope = {
  board: string;
  classLevel: string;
  subject: string;
  chapterIds: string[];
  chapterNames: string[];
};

export type VoiceConversationTurn = {
  role: "user" | "assistant";
  content: string;
};

export type IceServer = { urls: string | string[]; username?: string; credential?: string };

/** A picked lesson that is not ready yet (voice server lesson_progress event). */
export type LessonBuild = {
  topicIndex: number;
  topicTitle: string;
  status: "building" | "waiting" | "failed" | "ready";
  percent: number;
  stage: string;
  retryInSec?: number;
  readyTopics: { topicIndex: number; topicTitle: string }[];
};

/** Topic lesson mode (voice server lesson_step event): where the student is and what to note down. */
export type LessonCard = {
  topicIndex: number;
  topicTitle: string;
  totalTopics: number;
  step: number;
  totalSteps: number;
  phase: "hook" | "check" | "ready" | "explain_back" | "exam" | "done";
  title: string;
  keyPoints: string[];
  keyTerms: { term: string; meaning: string }[];
  question?: string;
  summary?: string[];
  score?: { correct: number; asked: number };
  sideQuestion?: boolean;
  part?: { n: number; total: number; title: string };
  roadmap?: string[];
  hardTerms?: { term: string; meaning: string }[];
  interactive?: {
    kind: "science_experiment" | "math_lesson";
    query: string;
    experimentType?: string;
    topicKey?: string;
  };
};
