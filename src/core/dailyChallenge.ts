// The daily course challenge and the result grids for sharing daily games. The challenge is the same
// few questions for everyone who has the course on a given day: they come from the course and the
// date alone, never from the player's own record, so classmates can compare without a server.

import { buildChallengeSet } from './exercise.ts';
import type { LetterMark } from './studyGames.ts';
import type { Course, Question } from './types.ts';

export const DAILY_SIZE = 6;
/** Days of results kept; the streak only looks back this far. */
export const DAILY_KEEP = 60;

/** r: right first time, h: right after a hint or a miss, w: never answered right. */
export type DayMark = 'r' | 'h' | 'w';

/** A day's results: course id -> one mark per question, in order. */
export type CourseDaily = Record<string, Record<string, string>>;

/** A stable number from the course and the day (FNV-1a), so every device deals the same set. */
export function dailySeed(courseId: string, day: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${courseId}|${day}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h & 0x7fffffff;
}

export function dailyQuestions(course: Course, day: string): Question[] {
  return buildChallengeSet(course, dailySeed(course.id, day), { perSkill: 1, maxSize: DAILY_SIZE });
}

/** The mark for a question from its first answer of the day. */
export function markFor(correct: boolean, usedHint: boolean): DayMark {
  return correct ? (usedHint ? 'h' : 'r') : 'w';
}

/**
 * The marks once every question is answered right: the first answer to each one decides, so a miss
 * that was then put right still shows as a miss.
 */
export function dayMarks(questionIds: readonly string[], first: ReadonlyMap<string, DayMark>, solved: ReadonlySet<string>): string {
  return questionIds.map((id) => first.get(id) ?? (solved.has(id) ? 'r' : 'w')).join('');
}

export const score = (marks: string): number => [...marks].filter((m) => m === 'r').length;

/** Records a finished day. The first result of a day stands: playing again is practice. */
export function recordDay(daily: CourseDaily | undefined, day: string, courseId: string, marks: string): CourseDaily {
  const out: CourseDaily = { ...(daily ?? {}) };
  if (out[day]?.[courseId]) return out;
  out[day] = { ...out[day], [courseId]: marks };
  const keep = Object.keys(out).sort().slice(-DAILY_KEEP);
  for (const k of Object.keys(out)) if (!keep.includes(k)) delete out[k];
  return out;
}

/** Days in a row, ending today or yesterday, with any course's challenge played. */
export function dayStreak(daily: CourseDaily | undefined, today: string): number {
  if (!daily) return 0;
  const played = (day: string) => Object.keys(daily[day] ?? {}).length > 0;
  let day = played(today) ? today : shiftDay(today, -1);
  let n = 0;
  while (played(day)) {
    n += 1;
    day = shiftDay(day, -1);
  }
  return n;
}

export function shiftDay(day: string, by: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const at = new Date(Date.UTC(y!, m! - 1, d! + by));
  return at.toISOString().slice(0, 10);
}

const MARK = /^[rhw]+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Two devices: the first result of each day stands, so the longer (more complete) one wins a tie. */
export function mergeDaily(a: CourseDaily | undefined, b: CourseDaily | undefined): CourseDaily | undefined {
  if (!a || !b) return a ?? b;
  const out: CourseDaily = {};
  for (const day of new Set([...Object.keys(a), ...Object.keys(b)])) {
    out[day] = { ...b[day], ...a[day] };
  }
  const keep = Object.keys(out).sort().slice(-DAILY_KEEP);
  return Object.fromEntries(keep.map((d) => [d, out[d]!]));
}

export function readDaily(raw: unknown): CourseDaily | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: CourseDaily = {};
  for (const [day, courses] of Object.entries(raw as Record<string, unknown>)) {
    if (!DAY.test(day) || !courses || typeof courses !== 'object' || Array.isArray(courses)) continue;
    const row: Record<string, string> = {};
    for (const [id, marks] of Object.entries(courses as Record<string, unknown>)) {
      if (typeof marks === 'string' && MARK.test(marks) && marks.length <= 30) row[id] = marks;
    }
    if (Object.keys(row).length) out[day] = row;
  }
  return Object.keys(out).length ? out : undefined;
}

// ---------- share texts ----------
// Coloured squares are how daily results travel in chats: they show how it went, not the answer.

const SQUARE: Record<DayMark | LetterMark, string> = { r: '🟩', h: '🟨', w: '🟥', right: '🟩', place: '🟨', none: '⬛' };

export function dayLabel(day: string, lang: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function challengeShare(courseTitle: string, day: string, marks: string, lang: string): string {
  const grid = [...marks].map((m) => SQUARE[m as DayMark]).join('');
  return `Courseify · ${courseTitle} · ${dayLabel(day, lang)}\n${grid} ${score(marks)}/${marks.length}`;
}

export function fiveShare(title: string, day: string, rows: readonly LetterMark[][], won: boolean, maxTries: number, lang: string): string {
  const grid = rows.map((row) => row.map((m) => SQUARE[m]).join('')).join('\n');
  return `Courseify · ${title} · ${dayLabel(day, lang)} · ${won ? rows.length : 'X'}/${maxTries}\n${grid}`;
}

/** A daily game with a single result: a time, or solved / not solved. */
export function lineShare(title: string, day: string, line: string, lang: string, ok?: boolean): string {
  const square = ok === undefined ? '' : ok ? '🟩 ' : '🟥 ';
  return `Courseify · ${title} · ${dayLabel(day, lang)}\n${square}${line}`;
}
