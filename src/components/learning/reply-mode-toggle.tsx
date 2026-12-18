import { BookOpenCheck, ListRestart } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { TutorReplyMode } from "@/lib/text-lesson";

interface Props {
  value: TutorReplyMode;
  onChange: (mode: TutorReplyMode) => void;
  disabled?: boolean;
}

/**
 * Revision / Learning switch for AI Tutor and AI Voice.
 * Revision: every question gets one answer. Learning: the tutor teaches the topic step by step.
 */
export function ReplyModeToggle({ value, onChange, disabled }: Props) {
  return (
    <ToggleGroup
      type="single"
      size="sm"
      variant="outline"
      value={value}
      disabled={disabled}
      onValueChange={(v) => {
        if (v === "normal" || v === "lesson") onChange(v);
      }}
      aria-label="How the tutor replies"
      className="gap-0"
    >
      <ToggleGroupItem
        value="lesson"
        aria-label="Learning"
        title="Learning: teach the topic step by step"
        className="h-8 gap-1.5 rounded-r-none px-2.5 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
      >
        <BookOpenCheck className="h-3.5 w-3.5" />
        <span className="hidden md:inline">Learning</span>
      </ToggleGroupItem>
      <ToggleGroupItem
        value="normal"
        aria-label="Revision"
        title="Revision: answer each question"
        className="-ml-px h-8 gap-1.5 rounded-l-none px-2.5 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
      >
        <ListRestart className="h-3.5 w-3.5" />
        <span className="hidden md:inline">Revision</span>
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
