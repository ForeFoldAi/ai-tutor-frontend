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
  | "turn_cancelled";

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
