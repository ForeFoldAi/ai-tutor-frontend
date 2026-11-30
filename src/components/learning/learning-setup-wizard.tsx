import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  Layers,
  Mic,
  PlayCircle,
  Trophy,
} from "lucide-react";
import { cn, cleanDisplayText } from "@/lib/utils";
import { brandImages } from "@/lib/brand-images";
import type { StudentSubjectApi } from "@/api/types";

export type LearningMethod = "ai-tutor" | "ai-voice" | "pre-recorded";

type WizardStep = 2 | 3 | 4;
type ChapterFilter = "all" | "not_started" | "in_progress" | "completed";
type ChapterStatus = "not_started" | "in_progress" | "completed";

interface ChapterItem {
  id: string;
  chapterLabel: string;
  badgeLabel: string;
  sortNum: number;
  sortSub: string;
  isRawPdf: number;
  title: string;
  subtitle: string;
  status: ChapterStatus;
  progress: number;
  iconBg: string;
}

interface LearningSetupWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: StudentSubjectApi | null;
  /** Real chapter progress from learning overview (chapter id → status). */
  chapterStatusById?: Record<string, ChapterStatus>;
  /** Topic-coverage % per chapter id (0–100). */
  chapterProgressById?: Record<string, number>;
  initialStep?: WizardStep;
  initialSelectedChapters?: string[];
  /** Called right before navigating to the tutor, so the host skips its own "close" redirect. */
  onStarted?: () => void;
}

const METHOD_OPTIONS: {
  id: LearningMethod;
  title: string;
  description: string;
  icon: typeof Bot;
  iconBg: string;
  recommended?: boolean;
  comingSoon?: boolean;
}[] = [
  {
    id: "ai-tutor",
    title: "Learn Mastro (Text to Text)",
    description:
      "Interactive chat with AI. Get step-by-step explanations, solve doubts, and practice questions.",
    icon: Bot,
    iconBg: "bg-primary/10",
    recommended: true,
  },
  {
    id: "ai-voice",
    title: "AI Voice Tutor",
    description:
      "Talk with AI using voice. Ask questions, listen to explanations, and learn hands-free.",
    icon: Mic,
    iconBg: "bg-accent/10",
  },
  {
    id: "pre-recorded",
    title: "Pre-recorded Videos",
    description: "Watch concept videos at your own pace with structured playlists.",
    icon: PlayCircle,
    iconBg: "bg-success/10",
    comingSoon: true,
  },
];

const CHAPTER_ICON_COLORS = [
  "bg-subject-math",
  "bg-subject-english",
  "bg-subject-science",
  "bg-subject-social",
  "bg-subject-cs",
];

const FILTER_TABS: { id: ChapterFilter; label: string }[] = [
  { id: "all", label: "All Chapters" },
  { id: "not_started", label: "Not Started" },
  { id: "in_progress", label: "In Progress" },
  { id: "completed", label: "Completed" },
];

function formatClassLevel(cl: string) {
  return cl.replace("CLASS_", "Class ");
}

function getChapterMeta(
  chapterId: string,
  statusById?: Record<string, ChapterStatus>,
  progressById?: Record<string, number>
): { status: ChapterStatus; progress: number } {
  const status = statusById?.[chapterId] ?? "not_started";
  if (progressById && chapterId in progressById) {
    const progress = Math.max(0, Math.min(100, Math.round(progressById[chapterId] ?? 0)));
    return { status, progress };
  }
  if (status === "completed") return { status, progress: 100 };
  if (status === "in_progress") return { status, progress: 50 };
  return { status: "not_started", progress: 0 };
}

function statusLabel(status: ChapterStatus) {
  if (status === "completed") return "Completed";
  if (status === "in_progress") return "In Progress";
  return "Not Started";
}

function statusBadgeClass(status: ChapterStatus) {
  if (status === "completed") return "bg-success/10 text-success";
  if (status === "in_progress") return "bg-primary/10 text-primary";
  return "bg-muted text-muted-foreground";
}

function progressBarClass(status: ChapterStatus) {
  if (status === "completed") return "[&>div]:bg-success";
  if (status === "in_progress") return "[&>div]:bg-primary";
  return "[&>div]:bg-muted-foreground/30";
}

function methodLabel(method: LearningMethod) {
  return METHOD_OPTIONS.find((m) => m.id === method)?.title ?? method;
}

function StepBadge({ step, title }: { step: number; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-brand text-xs font-bold text-primary-foreground">
        {step}
      </span>
      <span className="text-base font-bold text-foreground">{title}</span>
    </div>
  );
}

export function parseChapterInfo(fileName?: string | null, chapterTitle?: string | null) {
  const f = cleanDisplayText(fileName);
  const c = cleanDisplayText(chapterTitle);

  // 1. Try file_name for Chapter X.Y or Chapter X (e.g., "English - Chapter 7.A")
  let m = f.match(/(?:chapter|unit|ch)\s*[-_.]?\s*(\d+)(?:[.\s_-]*([a-zA-Z]))?\b/i);

  // 2. If not found in file_name, try chapterTitle for Chapter X or Unit X (e.g. "Chapter-1", "Unit 1")
  if (!m) {
    m = c.match(/(?:chapter|unit|ch)\s*[-_.]?\s*(\d+)(?:[.\s_-]+([a-zA-Z])\b(?![a-z]))?/i);
  }

  if (m) {
    const num = parseInt(m[1], 10);
    let sub = (m[2] || "").toUpperCase();
    if (!sub) {
      // Check if title has "Reading A", "Part A", etc.
      const rm = c.match(/(?:reading|part|section)\s+([a-zA-Z])\b/i);
      if (rm) {
        sub = rm[1].toUpperCase();
      }
    }
    const label = sub ? `Chapter ${num}${sub}` : `Chapter ${num}`;
    const badge = sub ? `${num}${sub}` : `${num}`;
    const isRawPdf = f.toLowerCase().endsWith(".pdf") ? 1 : 0;
    return { num, sub, label, badge, isRawPdf };
  }

  // Fallback: search for first standalone number
  const numMatch = c.match(/\b\d+\b/) || f.match(/\b\d+\b/);
  if (numMatch) {
    const num = parseInt(numMatch[0], 10);
    return { num, sub: "", label: `Chapter ${num}`, badge: `${num}`, isRawPdf: 1 };
  }

  return { num: 9999, sub: "", label: "Chapter", badge: "-", isRawPdf: 1 };
}

function getChapterSubtitle(
  subjectName: string,
  fileName: string | null | undefined,
  chapterLabel: string
): string {
  const f = cleanDisplayText(fileName);
  if (!f) return `${subjectName} - ${chapterLabel}`;

  // If file_name already has format like "English - Chapter 7.A"
  if (f.toLowerCase().includes("chapter") && !f.toLowerCase().endsWith(".pdf")) {
    return f;
  }

  // If file_name is something like "chapter-2.pdf" or "hepr101.pdf"
  if (f.toLowerCase().endsWith(".pdf")) {
    return `${subjectName} - ${chapterLabel}`;
  }

  return f;
}

export function LearningSetupWizard({
  open,
  onOpenChange,
  subject,
  chapterStatusById,
  chapterProgressById,
  initialStep,
  initialSelectedChapters,
  onStarted,
}: LearningSetupWizardProps) {
  const [, setLocation] = useLocation();
  const [step, setStep] = useState<WizardStep>(2);
  const [filter, setFilter] = useState<ChapterFilter>("all");
  const [selectedChapters, setSelectedChapters] = useState<Set<string>>(new Set());
  const [selectedMethod, setSelectedMethod] = useState<LearningMethod>("ai-tutor");

  const chapters: ChapterItem[] = useMemo(() => {
    if (!subject) return [];
    const items = subject.chapters.map((ch, idx) => {
      const id = String(ch.id);
      const meta = getChapterMeta(id, chapterStatusById, chapterProgressById);
      const parsed = parseChapterInfo(ch.file_name, ch.chapter);
      const rawTitle = cleanDisplayText(ch.chapter);
      const title = rawTitle || parsed.label;
      // Storage file names ("hesc101.pdf") mean nothing to a student; only show a real label.
      const fileLabel = cleanDisplayText(ch.file_name);
      const subtitle = /\.pdf$/i.test(fileLabel) || !fileLabel
        ? ""
        : fileLabel === title
          ? ""
          : getChapterSubtitle(subject.subject_name, ch.file_name, parsed.label);

      return {
        id,
        chapterLabel: parsed.label,
        badgeLabel: parsed.badge,
        sortNum: parsed.num !== 9999 ? parsed.num : idx + 1,
        sortSub: parsed.sub,
        isRawPdf: parsed.isRawPdf,
        title,
        subtitle,
        status: meta.status,
        progress: meta.progress,
        iconBg: CHAPTER_ICON_COLORS[idx % CHAPTER_ICON_COLORS.length],
      };
    });

    items.sort((a, b) => {
      if (a.sortNum !== b.sortNum) return a.sortNum - b.sortNum;
      if (a.sortSub !== b.sortSub) return a.sortSub.localeCompare(b.sortSub);
      if (a.isRawPdf !== b.isRawPdf) return a.isRawPdf - b.isRawPdf;
      return a.title.localeCompare(b.title);
    });

    return items;
  }, [subject, chapterStatusById, chapterProgressById]);

  const filteredChapters = useMemo(() => {
    if (filter === "all") return chapters;
    return chapters.filter((ch) => ch.status === filter);
  }, [chapters, filter]);

  const completedCount = chapters.filter((ch) => ch.status === "completed").length;
  const overallProgress = chapters.length
    ? Math.round(chapters.reduce((sum, ch) => sum + ch.progress, 0) / chapters.length)
    : 0;

  const selectedChapterItems = chapters.filter((ch) => selectedChapters.has(ch.id));

  useEffect(() => {
    if (!open) {
      setStep(2);
      setFilter("all");
      setSelectedChapters(new Set());
      setSelectedMethod("ai-tutor");
      return;
    }

    const searchParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const chaptersParam = searchParams?.get("chapters");
    const stepParam = searchParams?.get("step");

    if (initialSelectedChapters && initialSelectedChapters.length > 0) {
      setSelectedChapters(new Set(initialSelectedChapters));
      setStep(initialStep ?? (stepParam === "3" ? 3 : 2));
    } else if (chaptersParam) {
      const ids = chaptersParam.split(",").map((s) => s.trim()).filter(Boolean);
      setSelectedChapters(new Set(ids));
      setStep(stepParam === "3" ? 3 : (initialStep ?? 2));
    } else {
      setSelectedChapters(new Set());
      setStep(initialStep ?? 2);
    }
  }, [open, subject?.id, subject?.chapters.length, initialStep, initialSelectedChapters]);

  const toggleChapter = (chapterId: string) => {
    setSelectedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  };

  const allFilteredSelected =
    filteredChapters.length > 0 && filteredChapters.every((ch) => selectedChapters.has(ch.id));

  // Only touches the chapters visible under the current filter; other picks stay as they are.
  const toggleSelectAll = () => {
    setSelectedChapters((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) filteredChapters.forEach((ch) => next.delete(ch.id));
      else filteredChapters.forEach((ch) => next.add(ch.id));
      return next;
    });
  };

  const handleClose = () => onOpenChange(false);

  const handleBack = () => {
    if (step === 2) handleClose();
    else if (step === 3) setStep(2);
    else setStep(3);
  };

  const handleStartLearning = () => {
    if (!subject || selectedChapters.size === 0) return;

    const params = new URLSearchParams({
      board: subject.board,
      class: subject.class_level,
      subject: subject.subject_name,
      subjectId: String(subject.id),
      chapters: Array.from(selectedChapters).join(","),
      chapterNames: selectedChapterItems.map((ch) => ch.title).join("||"),
      greet: "1",
    });

    if (selectedMethod === "pre-recorded") return; // not available yet (card is disabled)
    const from = new URLSearchParams(window.location.search).get("from");
    if (from === "my-learning" || from === "dashboard") params.set("from", from);

    // Replace the chapter-picker URL so Back from the tutor returns to where the student
    // started (My Learning / Dashboard), not to a picker that pops open again.
    onStarted?.();
    handleClose();
    const path = selectedMethod === "ai-voice" ? "/voice-tutor" : "/ai-tutor";
    setLocation(`${path}?${params.toString()}`, { replace: true });
  };

  if (!subject) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[90vh] gap-0 overflow-hidden p-0 [&>button]:hidden transition-all duration-200",
          step === 2
            ? "w-[95vw] max-w-5xl xl:max-w-6xl"
            : "w-[calc(100%-1.5rem)] max-w-xl sm:max-w-2xl"
        )}
      >
        <div className="flex max-h-[90vh] flex-col bg-card">
          {/* Step header strip */}
          <div className="border-b border-border/60 px-5 py-4">
            {step === 2 && <StepBadge step={2} title="Select Chapter" />}
            {step === 3 && <StepBadge step={3} title="Choose Learning Method" />}
            {step === 4 && <StepBadge step={4} title="Review & Start" />}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {step === 2 && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={handleBack}>
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-subject-math">
                    <BookOpen className="h-5 w-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-foreground">{subject.subject_name}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatClassLevel(subject.class_level)} ({subject.board})
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">Progress Overview</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {completedCount} / {chapters.length} Chapters Completed
                      </p>
                      <div className="mt-3 flex items-center gap-3">
                        <Progress value={overallProgress} className="h-2.5 flex-1" />
                        <span className="text-sm font-semibold text-foreground">{overallProgress}%</span>
                      </div>
                    </div>
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950/40">
                      <Trophy className="h-5 w-5 text-amber-600" />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {FILTER_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={cn(
                        "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                        filter === tab.id
                          ? "bg-gradient-brand text-primary-foreground"
                          : "border border-border/60 bg-background text-muted-foreground hover:border-primary/30"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {chapters.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border/60 p-8 text-center">
                    <p className="font-medium text-foreground">No chapters available</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Textbook chapters will appear here once uploaded for this subject.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                    {filteredChapters.map((chapter) => {
                      const isSelected = selectedChapters.has(chapter.id);
                      return (
                        <button
                          key={chapter.id}
                          type="button"
                          onClick={() => toggleChapter(chapter.id)}
                          className={cn(
                            "relative rounded-2xl border p-3.5 text-left transition-all sm:p-4 min-h-[160px] flex flex-col justify-between",
                            isSelected
                              ? "border-green-500 bg-green-50 shadow-sm ring-1 ring-green-500/25 dark:bg-green-950/25"
                              : "border-border/60 bg-background hover:border-green-500/40"
                          )}
                        >
                          <div
                            className={cn(
                              "absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors",
                              isSelected
                                ? "border-green-600 bg-green-600 text-white"
                                : "border-muted-foreground/25 bg-background"
                            )}
                          >
                            {isSelected ? <Check className="h-3 w-3" /> : null}
                          </div>
                          <div className="flex flex-col gap-2 pr-6">
                            <div
                              className={cn(
                                "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white",
                                isSelected ? "bg-green-600" : chapter.iconBg
                              )}
                            >
                              {chapter.badgeLabel}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-primary">
                                {chapter.chapterLabel}
                              </p>
                              <p
                                className={cn(
                                  "line-clamp-2 text-sm font-semibold leading-snug",
                                  isSelected ? "text-green-800 dark:text-green-100" : "text-foreground"
                                )}
                              >
                                {chapter.title}
                              </p>
                              {chapter.subtitle ? (
                                <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                                  {chapter.subtitle}
                                </p>
                              ) : null}
                            </div>
                            <Badge
                              className={cn(
                                "w-fit border-0 text-xs font-medium lg:text-[10px]",
                                isSelected
                                  ? "bg-green-600/15 text-green-700 dark:text-green-300"
                                  : statusBadgeClass(chapter.status)
                              )}
                            >
                              {statusLabel(chapter.status)}
                            </Badge>
                            <div className="flex items-center gap-2">
                              <Progress
                                value={chapter.progress}
                                className={cn(
                                  "h-1.5 flex-1",
                                  isSelected ? "[&>div]:bg-green-600" : progressBarClass(chapter.status)
                                )}
                              />
                              <span
                                className={cn(
                                  "w-9 text-right text-xs font-medium lg:w-8",
                                  isSelected ? "text-green-700 dark:text-green-300" : "text-muted-foreground"
                                )}
                              >
                                {chapter.progress}%
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={handleBack}>
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                  <div>
                    <p className="text-lg font-bold text-foreground">Learning Method</p>
                    <p className="text-sm text-muted-foreground">How would you like to learn?</p>
                  </div>
                </div>

                <div className="space-y-3">
                  {METHOD_OPTIONS.map((method) => {
                    const isSelected = selectedMethod === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        disabled={method.comingSoon}
                        aria-disabled={method.comingSoon}
                        onClick={() => !method.comingSoon && setSelectedMethod(method.id)}
                        className={cn(
                          "flex w-full items-start gap-4 rounded-2xl border p-4 text-left transition-all",
                          method.comingSoon && "cursor-not-allowed opacity-60",
                          isSelected
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-border/60 bg-background hover:border-primary/20"
                        )}
                      >
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-primary/5 to-accent/10">
                          {method.id === "ai-tutor" ? (
                            <img
                              src={brandImages.chatbot}
                              alt=""
                              aria-hidden
                              className="h-full w-full object-contain p-1"
                            />
                          ) : (
                            <div
                              className={cn(
                                "flex h-full w-full items-center justify-center",
                                method.iconBg
                              )}
                            >
                              <method.icon
                                className={cn(
                                  "h-6 w-6",
                                  method.id === "ai-voice" ? "text-accent" : "text-success"
                                )}
                              />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-foreground">{method.title}</p>
                            {method.comingSoon && (
                              <Badge variant="secondary">Coming soon</Badge>
                            )}
                            {method.recommended && (
                              <Badge className="bg-primary/10 text-primary hover:bg-primary/10">
                                Recommended
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">{method.description}</p>
                        </div>
                        <div
                          className={cn(
                            "mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
                            isSelected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-muted-foreground/30"
                          )}
                        >
                          {isSelected && <Check className="h-3 w-3" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-2xl border border-border/60 bg-gradient-to-r from-primary/5 via-accent/5 to-brand-secondary/5 p-4">
                  <div className="flex items-center gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">Why use Learn Mastro?</p>
                      <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                        {[
                          "Personalized explanations",
                          "Instant answers to any question",
                          "Practice and quizzes",
                          "Available 24/7",
                        ].map((item) => (
                          <li key={item} className="flex items-center gap-2">
                            <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <img
                      src={brandImages.chatbot}
                      alt=""
                      aria-hidden
                      className="hidden h-24 w-24 shrink-0 object-contain sm:block"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={handleBack}>
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                  <div>
                    <p className="text-lg font-bold text-foreground">Review Your Selection</p>
                    <p className="text-sm text-muted-foreground">Please review before you start</p>
                  </div>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      icon: BookOpen,
                      label: "Subject",
                      value: subject.subject_name,
                    },
                    {
                      icon: Layers,
                      label: "Chapters",
                      value: `${selectedChapters.size} Chapter${selectedChapters.size === 1 ? "" : "s"} Selected`,
                      sub: selectedChapterItems.map((ch) => `${ch.chapterLabel}: ${ch.title}`).join(", "),
                    },
                    {
                      icon: Bot,
                      label: "Learning Method",
                      value: methodLabel(selectedMethod),
                    },
                    
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-start gap-3 rounded-2xl border border-border/60 bg-muted/20 p-4"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                        <row.icon className="h-5 w-5 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground">{row.label}</p>
                        <p className="font-semibold text-foreground">{row.value}</p>
                        {"sub" in row && row.sub && (
                          <p className="mt-0.5 text-sm text-muted-foreground">{row.sub}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-border/60 bg-gradient-to-r from-primary/5 via-accent/5 to-brand-secondary/5 p-4">
                  <div className="flex items-center gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">You can change these selections anytime</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Your progress will be saved automatically
                      </p>
                    </div>
                    <img
                      src="/login-right.webp"
                      alt=""
                      aria-hidden
                      className="h-20 w-20 shrink-0 object-contain"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-border/60 bg-card px-6 py-4">
            {step === 2 && (
              <div className="flex items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                  <Checkbox
                    checked={allFilteredSelected}
                    onCheckedChange={toggleSelectAll}
                  />
                  Select All
                </label>
                <Button
                  className="bg-gradient-brand h-10 px-6 font-semibold shadow-xs"
                  disabled={selectedChapters.size === 0}
                  onClick={() => setStep(3)}
                >
                  Continue ({selectedChapters.size} selected)
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            )}

            {step === 3 && (
              <Button className="h-11 w-full bg-gradient-brand" onClick={() => setStep(4)}>
                Continue
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            )}

            {step === 4 && (
              <Button
                className="h-11 w-full bg-gradient-brand"
                onClick={handleStartLearning}
                disabled={selectedChapters.size === 0}
              >
                Start Learning
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
