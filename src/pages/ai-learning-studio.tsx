import { useEffect, useRef, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { Button } from "@/components/ui/button";

import {
  BookOpen,
  AlertCircle,
  RefreshCw,
  Calculator,
  FlaskConical,
  Globe,
  Monitor,
  Lightbulb,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PageShell } from "@/components/page-shell";
import { AskAiTutorButton } from "@/components/ask-ai-tutor-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAskAiTutorStore, type AskAiTutorMode } from "@/lib/ask-ai-tutor-store";
import { AiTutorStudioSkeleton } from "@/components/skeletons/student-page-skeletons";
import { useAuthStore } from "@/lib/auth-store";
import { LearningSetupWizard } from "@/components/learning/learning-setup-wizard";
import { MSG, studentFriendlyError } from "@/lib/student-messages";
import { useLearningOverview } from "@/hooks/use-learning-overview";
import {
  tutorResumeHref,
  type LearningSubjectApi,
  type RecommendedTopicApi,
} from "@/api/learning";
import type { StudentSubjectApi } from "@/api/types";

type SubjectConfig = {
  icon: typeof Calculator;
  color: string;
  bg: string;
  cardBg: string;
};

const SUBJECT_CONFIG: Record<string, SubjectConfig> = {
  Mathematics: {
    icon: Calculator,
    color: "text-subject-math",
    bg: "bg-subject-math",
    cardBg: "bg-subject-math/10",
  },
  Science: {
    icon: FlaskConical,
    color: "text-subject-science",
    bg: "bg-subject-science",
    cardBg: "bg-subject-science/10",
  },
  English: {
    icon: Globe,
    color: "text-subject-english",
    bg: "bg-subject-english",
    cardBg: "bg-subject-english/10",
  },
  "Social Studies": {
    icon: BookOpen,
    color: "text-subject-social",
    bg: "bg-subject-social",
    cardBg: "bg-subject-social/10",
  },
  "Computer Science": {
    icon: Monitor,
    color: "text-subject-cs",
    bg: "bg-subject-cs",
    cardBg: "bg-subject-cs/10",
  },
  Computer: {
    icon: Monitor,
    color: "text-subject-cs",
    bg: "bg-subject-cs",
    cardBg: "bg-subject-cs/10",
  },
};

const FALLBACK_CONFIG: SubjectConfig = {
  icon: BookOpen,
  color: "text-primary",
  bg: "bg-primary",
  cardBg: "bg-primary/10",
};

/** Uploaded names carry the book ("Science - Curiosity", "Social - Part-I"): match the subject part. */
function getSubjectConfig(name: string) {
  if (SUBJECT_CONFIG[name]) return SUBJECT_CONFIG[name];
  const n = (name || "").toLowerCase();
  if (n.startsWith("math")) return SUBJECT_CONFIG.Mathematics;
  if (n.startsWith("science")) return SUBJECT_CONFIG.Science;
  if (n.startsWith("english")) return SUBJECT_CONFIG.English;
  if (n.startsWith("social")) return SUBJECT_CONFIG["Social Studies"] ?? FALLBACK_CONFIG;
  if (n.startsWith("computer")) return SUBJECT_CONFIG.Computer;
  return FALLBACK_CONFIG;
}

const QUICK_START: Array<{
  title: string;
  description: string;
  image: string;
  bg: string;
  mode: AskAiTutorMode;
}> = [
    {
      title: "Ask Questions",
      description: "Ask anything from your textbook",
      image: "/assests/ask.png",
      bg: "bg-blue-50 dark:bg-blue-950/30",
      mode: "ask",
    },
    {
      title: "Practice Problems",
      description: "Practice what you've learned",
      image: "/assests/pratice.png",
      bg: "bg-pink-50 dark:bg-pink-950/30",
      mode: "practice",
    },
    {
      title: "Explain a Topic",
      description: "Learn it step by step",
      image: "/assests/explain.png",
      bg: "bg-amber-50 dark:bg-amber-950/30",
      mode: "explain",
    },
  ];

function toStudentSubject(s: LearningSubjectApi): StudentSubjectApi {
  return {
    id: String(s.id),
    board: s.board,
    class_level: s.class_level,
    subject_name: s.subject_name,
    chapters: s.chapters.map((c) => ({
      id: String(c.id),
      chapter: c.chapter,
      file_name: c.file_name,
    })),
  };
}

function StudioHomeView({
  recommendedTopics,
  loading,
  error,
  onRetry,
  retrying,
}: {
  recommendedTopics: RecommendedTopicApi[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  retrying?: boolean;
}) {
  const [, setLocation] = useLocation();
  const openAskAiTutor = useAskAiTutorStore((s) => s.openAskAiTutor);
  const { user } = useAuthStore();
  const firstName = user?.fullName?.split(" ")[0] || "Student";

  const openRecommended = (topic: RecommendedTopicApi) => {
    setLocation(
      tutorResumeHref({
        board: topic.board,
        class_level: topic.class_level,
        subject_name: topic.subject_name,
        subject_id: topic.subject_id,
        chapter_id: topic.chapter_id,
        chapter_name: topic.chapter_name,
        topic: topic.title,
        agent_mode: "explain",
        greet: true,
      })
    );
  };

  if (loading) {
    return <AiTutorStudioSkeleton />;
  }

  if (error) {
    return (
      <PageShell size="standard" contentClassName="min-h-[20rem] flex-1 items-center justify-center">
        <div className="flex flex-col items-center justify-center gap-3 text-center">
          <AlertCircle className="h-8 w-8 text-destructive" />
          <p className="font-medium text-destructive">{MSG.subjectsLoad}</p>
          <p className="max-w-md text-sm text-muted-foreground">{error}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-1 gap-2"
            onClick={onRetry}
            disabled={retrying}
          >
            <RefreshCw className={cn("h-4 w-4", retrying && "animate-spin")} />
            {retrying ? "Refreshing…" : MSG.refresh}
          </Button>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell contentClassName="min-h-0 flex-1">
      <div className="flex min-w-0 items-center sm:items-start justify-between gap-2 sm:gap-3 lg:items-center lg:gap-4">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h1 className="truncate text-xl font-bold text-foreground sm:text-2xl">Hi {firstName}!</h1>
          <p className="hidden text-sm text-muted-foreground sm:block">
            Your personal AI learning assistant
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <AskAiTutorButton className="h-8 shrink-0 px-3 sm:h-9 sm:px-4">
            Ask Learn Mastro
          </AskAiTutorButton>
          <ThemeToggle className="hidden lg:flex" />
        </div>
      </div>


      <div className="flex min-h-0 flex-1 flex-col sm:block sm:flex-none">
        <h2 className="text-base font-semibold text-foreground sm:text-lg">
          Quick Start with Learn Mastro
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
          Ask, practice, or get an explanation
          <span className="hidden sm:inline"> — subject is detected from your question</span>
        </p>
        <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 grid-rows-3 gap-2 sm:grid-cols-3 sm:grid-rows-none sm:gap-3">
          {QUICK_START.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => openAskAiTutor(item.mode)}
              className={cn(
                "flex h-full flex-col overflow-hidden rounded-2xl border border-border/60 text-center shadow-card transition-all hover:border-primary/30 hover:shadow-card-hover active:scale-[0.99] sm:text-left lg:text-center",
                item.bg
              )}
            >
              <div className="flex h-0 min-h-16 w-full flex-1 items-center justify-center px-3 pt-3 sm:contents">
                <img
                  src={item.image}
                  alt=""
                  className="aspect-video h-full max-w-full rounded-xl bg-white object-contain shadow-sm ring-1 ring-black/5 sm:h-auto sm:w-full sm:rounded-none sm:bg-transparent sm:object-cover sm:shadow-none sm:ring-0"
                />
              </div>
              <div className="min-w-0 flex-none px-4 py-2.5 sm:flex-1 sm:p-4">
                <p className="text-sm font-semibold leading-snug text-foreground">{item.title}</p>
                <p className="mt-1 truncate text-xs leading-snug text-muted-foreground">
                  {item.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {recommendedTopics.length > 0 ? (
        <div className="hidden sm:block">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                AI Recommended for you
              </h2>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRetry}
              disabled={retrying}
              className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", retrying && "animate-spin")} />
              Refresh
            </Button>
          </div>
          <p className="mb-3 text-sm text-muted-foreground">
            Topics picked from your progress — tap one to start with Learn Mastro
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {recommendedTopics.map((topic) => {
              const config = getSubjectConfig(topic.subject_name);
              return (
                <button
                  key={`${topic.subject_id}-${topic.chapter_id}-${topic.title}`}
                  type="button"
                  onClick={() => openRecommended(topic)}
                  className="min-w-0 rounded-2xl border border-border/60 bg-card p-4 text-left shadow-card transition-all hover:border-primary/30 hover:shadow-card-hover"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white",
                        config.bg
                      )}
                    >
                      <Lightbulb className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{topic.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{topic.subject_name}</p>
                      <p className="mt-1.5 text-xs text-primary">{topic.reason}</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </PageShell>
  );
}

export default function AILearningStudioPage() {
  const [match, params] = useRoute<{ subjectId: string }>("/ai-learning-studio/subject/:subjectId");
  const [, setLocation] = useLocation();

  const { data, isLoading, isFetching, error, refetch } = useLearningOverview();
  const subjects = data?.subjects ?? [];
  const loading = isLoading && subjects.length === 0;
  const retrying = isFetching && !isLoading;
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardSubjectId, setWizardSubjectId] = useState<string | null>(null);
  // ponytail: query ?from= is enough until chapter pick gets its own route
  const [wizardReturnTo, setWizardReturnTo] = useState("/ai-learning-studio");
  const startedRef = useRef(false);

  const wizardSubjectApi =
    subjects.find((s) => String(s.id) === wizardSubjectId) ?? null;
  const wizardSubject = wizardSubjectApi ? toStudentSubject(wizardSubjectApi) : null;

  const openWizard = (subjectId: string) => {
    setWizardSubjectId(subjectId);
    setWizardOpen(true);
  };

  const handleWizardOpenChange = (open: boolean) => {
    setWizardOpen(open);
    if (!open) {
      setWizardSubjectId(null);
      // Start Learning navigates on its own; only a plain close goes back.
      if (match && !startedRef.current) setLocation(wizardReturnTo);
      startedRef.current = false;
    }
  };

  useEffect(() => {
    if (match && params?.subjectId && subjects.length > 0 && !loading) {
      const from = new URLSearchParams(window.location.search).get("from");
      setWizardReturnTo(
        from === "my-learning"
          ? "/my-learning"
          : from === "dashboard"
            ? "/dashboard"
            : from?.startsWith("/")
              ? from
              : "/ai-learning-studio"
      );
      openWizard(params.subjectId);
    }
  }, [match, params?.subjectId, subjects.length, loading, window.location.search]);

  return (
    <>
      <StudioHomeView
        recommendedTopics={data?.recommended_topics ?? []}
        loading={loading}
        error={error ? studentFriendlyError(error, MSG.subjectsLoad) : null}
        onRetry={() => void refetch()}
        retrying={retrying}
      />
      <LearningSetupWizard
        open={wizardOpen}
        onOpenChange={handleWizardOpenChange}
        onStarted={() => {
          startedRef.current = true;
        }}
        subject={wizardSubject}
        chapterStatusById={
          wizardSubjectApi
            ? Object.fromEntries(
              wizardSubjectApi.chapters.map((c) => [String(c.id), c.status])
            )
            : undefined
        }
        chapterProgressById={
          wizardSubjectApi
            ? Object.fromEntries(
              wizardSubjectApi.chapters.map((c) => [String(c.id), c.progress ?? 0])
            )
            : undefined
        }
      />
    </>
  );
}
