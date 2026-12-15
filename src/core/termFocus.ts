// Which study-game terms need practice: a term is weak when the lesson that teaches it has a review
// due, is fading, or has a question whose latest answer was wrong, and also when the player lost it
// in a word game. Weak terms are dealt first. Playing never moves a review date: spotting a word in a
// game is easier than recalling the answer to a question.

import { indexQuestions } from './mistakes.ts';
import { isCardDue, isFading } from './srs.ts';
import { shuffle } from './studyGames.ts';
import type { Rng } from './drills.ts';
import type { Course, CourseMastery, CourseProgress } from './types.ts';

/** Lessons of a course that want practice right now. */
export function weakLessons(course: Course, mastery: CourseMastery | undefined, progress: CourseProgress | undefined, now: Date = new Date()): Set<string> {
  const lessons = new Set<string>();
  for (const module of course.modules) for (const lesson of module.lessons ?? []) lessons.add(lesson.id);
  const out = new Set<string>();
  for (const card of Object.values(mastery?.cards ?? {})) {
    if (lessons.has(card.skillId) && isCardDue(card, now)) out.add(card.skillId);
  }
  for (const id of lessons) if (!out.has(id) && isFading(mastery, id, now)) out.add(id);
  if (progress) {
    for (const [qid, loc] of indexQuestions(course)) {
      const answer = progress.answers[qid];
      if (answer && !answer.correct && lessons.has(loc.itemId)) out.add(loc.itemId);
    }
  }
  return out;
}

export interface Focus {
  lessons: ReadonlySet<string>;
  /** Term ids lost in a word game and not won since. */
  missed: ReadonlySet<string>;
}

export const noFocus: Focus = { lessons: new Set(), missed: new Set() };

export function isWeak(term: { id: string; lessonId?: string }, focus: Focus): boolean {
  return focus.missed.has(term.id) || (term.lessonId !== undefined && focus.lessons.has(term.lessonId));
}

/** The terms shuffled, weak ones first. */
export function focusOrder<T extends { id: string; lessonId?: string }>(terms: readonly T[], focus: Focus, rng: Rng): T[] {
  const mixed = shuffle(terms, rng);
  return [...mixed.filter((t) => isWeak(t, focus)), ...mixed.filter((t) => !isWeak(t, focus))];
}

/** At most this many lost terms are remembered per course; the oldest go first. */
export const MISSED_CAP = 40;

/** A word game ended: a lost term is remembered, a term won without help is forgotten again. */
export function noteResult(missed: readonly string[] | undefined, termId: string, won: boolean, help: boolean): string[] {
  const rest = (missed ?? []).filter((id) => id !== termId);
  if (won) return help ? [...(missed ?? [])] : rest;
  return [...rest, termId].slice(-MISSED_CAP);
}
