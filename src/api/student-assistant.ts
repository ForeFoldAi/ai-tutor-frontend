import { apiFetch, authFetch } from "@/api";
import type { TutorChatMessageApi } from "@/api/learning";
import type { AskAiTutorMode } from "@/lib/ask-ai-tutor-store";

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

export interface StudentAssistantSuggestions {
  greeting: string;
  suggested_prompts: string[];
}

export interface StudentAssistantChatResponse {
  answer: string;
  suggested_prompts: string[];
}

export async function getStudentAssistantSuggestions(
  agentMode: AskAiTutorMode = "free",
): Promise<StudentAssistantSuggestions> {
  const qs = agentMode !== "free" ? `?agent_mode=${encodeURIComponent(agentMode)}` : "";
  return apiFetch<StudentAssistantSuggestions>(`/auth/student/assistant/suggestions${qs}`);
}

export async function sendStudentAssistantMessage(
  query: string,
  conversationHistory?: ConversationTurn[],
  agentMode: AskAiTutorMode = "free",
): Promise<StudentAssistantChatResponse> {
  return apiFetch<StudentAssistantChatResponse>("/auth/student/assistant/chat", {
    method: "POST",
    body: JSON.stringify({
      query,
      conversation_history: conversationHistory ?? [],
      agent_mode: agentMode,
    }),
  });
}

const historyUrl = (mode: AskAiTutorMode) => `/auth/student/assistant/history?agent_mode=${encodeURIComponent(mode)}`;

export async function getAssistantHistory(mode: AskAiTutorMode): Promise<TutorChatMessageApi[]> {
  return (await apiFetch<{ messages: TutorChatMessageApi[] }>(historyUrl(mode))).messages;
}

/** Adds to what is saved; never removes messages another tab wrote. */
export async function saveAssistantHistory(mode: AskAiTutorMode, messages: TutorChatMessageApi[]): Promise<void> {
  await apiFetch(historyUrl(mode), { method: "PUT", body: JSON.stringify({ messages }) });
}

export async function clearAssistantHistory(mode: AskAiTutorMode): Promise<boolean> {
  return (await apiFetch<{ saved: boolean }>(historyUrl(mode), { method: "DELETE" })).saved;
}

/** A live web result the answer used (free mode, time-sensitive questions). */
export interface WebSource {
  n: number;
  title: string;
  url: string;
  site: string;
}

/** Safe-search web image from an explicit “show me a picture…” ask (free mode). */
export interface WebImage {
  url: string;
  description?: string;
}

export async function streamStudentAssistantMessage(
  query: string,
  handlers: {
    onToken: (chunk: string) => void;
    onSources?: (sources: WebSource[]) => void;
    onImages?: (images: WebImage[]) => void;
  },
  conversationHistory?: ConversationTurn[],
  agentMode: AskAiTutorMode = "free",
  imageIds?: string[],
  webSearch = false,
  signal?: AbortSignal,
): Promise<void> {
  const res = await authFetch("/auth/student/assistant/chat/stream", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      conversation_history: conversationHistory ?? [],
      agent_mode: agentMode,
      image_ids: imageIds?.length ? imageIds : undefined,
      web_search: webSearch || undefined,
      web_search_available: true,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Chat failed");
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response stream");

  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const evt = JSON.parse(line) as {
          type: string;
          content?: string;
          sources?: WebSource[];
          images?: WebImage[];
        };
        if (evt.type === "done") finished = true;
        if (evt.type === "token" && evt.content) handlers.onToken(evt.content);
        if (evt.type === "sources" && Array.isArray(evt.sources)) {
          // Only real web links reach the page.
          handlers.onSources?.(evt.sources.filter((x) => /^https?:\/\//.test(x.url)));
        }
        if (evt.type === "images" && Array.isArray(evt.images)) {
          handlers.onImages?.(
            evt.images.filter((x) => typeof x?.url === "string" && /^https?:\/\//.test(x.url)),
          );
        }
        if (evt.type === "error" && evt.content) throw new Error(evt.content);
      } catch (e) {
        if (e instanceof Error && e.message && !e.message.includes("JSON")) throw e;
        // Skip a torn NDJSON line rather than aborting the whole reply.
      }
    }
  }
  if (!finished) throw new Error("stream ended early");
}
