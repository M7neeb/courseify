// Shared by the four study games: which courses can feed a game, the terms of a course, and saving
// the study record inside the games record (so it gets the same backup and sync).

import { activeCourses, app, courseSettings, displayTitle } from '../../core/state.svelte.ts';
import { MIN_TERMS, studyTerms, termsFor, type StudyGame, type StudyTerm } from '../../core/studyTerms.ts';
import { emptyStudy, type StudyRecord } from '../../core/studyRecord.ts';
import { arcadeRecord, saveArcade } from '../play/chessStore.svelte.ts';
import { weakLessons, type Focus } from '../../core/termFocus.ts';
import type { Course } from '../../core/types.ts';

export function studyRecord(): StudyRecord {
  return arcadeRecord().study ?? emptyStudy();
}

export async function saveStudy(next: StudyRecord, check = false): Promise<void> {
  await saveArcade({ ...arcadeRecord(), study: next }, check);
}

export const langOf = (courseId: string) => courseSettings(courseId).explanationLanguage;

/** The terms a game can use from a course (or one of its units). */
export function gameTerms(game: StudyGame, courseId: string, moduleId?: string): StudyTerm[] {
  const course = app.courses.find((c) => c.id === courseId);
  return course ? termsFor(game, studyTerms(course, langOf(course.id), moduleId)) : [];
}

export interface CourseChoice {
  id: string;
  title: string;
  units: { id: string; title: string }[];
}

/** Courses with enough terms for the game, each with the units that have enough on their own. */
export function courseChoices(game: StudyGame): CourseChoice[] {
  const out: CourseChoice[] = [];
  for (const course of activeCourses()) {
    const lang = langOf(course.id);
    if (termsFor(game, studyTerms(course, lang)).length < MIN_TERMS[game]) continue;
    const units = course.modules
      .filter((m) => termsFor(game, studyTerms(course, lang, m.id)).length >= MIN_TERMS[game])
      .map((m) => ({ id: m.id, title: m.title }));
    out.push({ id: course.id, title: displayTitle(course), units });
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

/** The course to start with: the one played last if it still fits, else the first. */
export function startingChoice(game: StudyGame, choices: readonly CourseChoice[]): { courseId: string; moduleId?: string } | undefined {
  const rec = studyRecord();
  const last = choices.find((c) => c.id === rec.course);
  if (last) return last.units.some((u) => u.id === rec.module) ? { courseId: last.id, moduleId: rec.module } : { courseId: last.id };
  return choices[0] ? { courseId: choices[0].id } : undefined;
}

/** What to practise in a course: lessons with reviews due or wrong answers, and terms lost in a game. */
export function focusFor(courseId: string): Focus {
  const course = app.courses.find((c) => c.id === courseId);
  const lessons = course ? weakLessons(course, app.mastery[courseId], app.progress[courseId]) : new Set<string>();
  return { lessons, missed: new Set(studyRecord().missed?.[courseId] ?? []) };
}

/** A random number seed for a new round. */
export const newSeed = () => Math.floor(Math.random() * 2 ** 31);
