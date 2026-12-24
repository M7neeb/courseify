// Spaced recall inside the course: a lesson opens with a couple of due questions from the lessons
// before it. Reviews then happen while studying, not only on the Review page, and each lesson mixes
// the new idea with older ones.

import { indexQuestions } from './mistakes.ts';
import { dueCards, todayQueue } from './srs.ts';
import type { Course, CourseMastery, Question, QuestionKind } from './types.ts';

/** How many earlier questions a lesson starts with. */
export const RECALL_COUNT = 2;

// Quick kinds only: a lesson should not open with a coding task or a chess puzzle.
const QUICK_KINDS: readonly QuestionKind[] = ['multiple-choice', 'true-false', 'short-answer', 'fill-blank', 'numeric', 'multi-select', 'matching', 'ordering', 'comma'];

/**
 * The due questions from lessons before `lessonId`, most urgent first, one per variant group,
 * mixed across lessons. Empty when nothing earlier is due.
 */
export function lessonRecall(course: Course, mastery: CourseMastery | undefined, lessonId: string, now: Date = new Date(), count = RECALL_COUNT): Question[] {
  if (!mastery || count <= 0) return [];
  const lessons = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const at = lessons.indexOf(lessonId);
  if (at <= 0) return [];
  const earlier = new Set(lessons.slice(0, at));
  const index = indexQuestions(course);
  const usable = (qid: string) => {
    const q = index.get(qid)?.question;
    return q !== undefined && QUICK_KINDS.includes(q.kind);
  };
  const due = dueCards([course], { [course.id]: mastery }, (_, qid) => usable(qid), now, [], (_, qid) => index.get(qid)?.question.variantGroup).filter((card) =>
    earlier.has(card.skillId)
  );
  return todayQueue(due, 0, count).cards.map((card) => index.get(card.questionId)!.question);
}
