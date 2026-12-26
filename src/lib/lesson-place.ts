/**
 * Where a student stopped in a chapter's topic lesson, shared by AI Voice and the typed tutor.
 * Each used to keep its own lesson only, so ending a call at step 7 and coming back (by voice or
 * by typing) started again at step 1 (live test 2026-12-23).
 */
import { useCallback, useMemo } from "react";
import { useAuthStore } from "@/lib/auth-store";
import type { LessonCard } from "@/types/voice";
import type { LessonPlace } from "@/lib/topic-lesson";

const keyFor = (userId: string, chapterId: string) => `tutorLessonPlace:${userId}:${chapterId}`;

export function readLessonPlace(userId: string, chapterId: string): LessonPlace | null {
  try {
    const p = JSON.parse(window.localStorage.getItem(keyFor(userId, chapterId)) || "null") as LessonPlace | null;
    return p && Number.isInteger(p.topicIndex) && Number.isInteger(p.step) && p.topicTitle ? p : null;
  } catch {
    return null;
  }
}

export function saveLessonPlace(userId: string, chapterId: string, card: LessonCard | null | undefined): void {
  if (!card || card.phase === "hook") return; // nothing taught yet: keep the older place
  try {
    const key = keyFor(userId, chapterId);
    if (card.phase === "done") {
      if (readLessonPlace(userId, chapterId)?.topicIndex === card.topicIndex) window.localStorage.removeItem(key);
      return;
    }
    // A finished step ("ready") is not taught again: carry on at the next one.
    const step = card.phase === "ready" ? Math.min(card.step, card.totalSteps - 1) : Math.max(0, card.step - 1);
    const place: LessonPlace = { topicIndex: card.topicIndex, topicTitle: card.topicTitle, step };
    window.localStorage.setItem(key, JSON.stringify(place));
  } catch {
    /* private mode: the lesson just starts from the beginning next time */
  }
}

/** Read and save the signed-in student's place in this chapter. */
export function useLessonPlace(chapterId: string | number | null | undefined) {
  const userId = useAuthStore((s) => s.user?.id);
  const ready = userId != null && chapterId != null && chapterId !== "";
  const read = useCallback(() => (ready ? readLessonPlace(String(userId), String(chapterId)) : null), [ready, userId, chapterId]);
  const save = useCallback(
    (card: LessonCard | null | undefined) => {
      if (ready) saveLessonPlace(String(userId), String(chapterId), card);
    },
    [ready, userId, chapterId],
  );
  return useMemo(() => ({ read, save }), [read, save]);
}
