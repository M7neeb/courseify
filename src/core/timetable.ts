// The weekly timetable: which subject comes when.

import { dayKey } from './activity.ts';
import { dayAfter } from './homework.ts';
import { byId, dated, isTime, mergeList } from './listRecords.ts';
import type { ClassHour } from './types.ts';
export type { ClassHour } from './types.ts';

export type NewLesson = Pick<ClassHour, 'day' | 'start' | 'end' | 'subject' | 'room'>;

const tidy = (l: NewLesson): NewLesson => ({ day: l.day, start: l.start, end: l.end, subject: l.subject.trim(), room: l.room.trim() });
const byTime = (a: ClassHour, b: ClassHour) => a.start.localeCompare(b.start) || a.createdAt.localeCompare(b.createdAt);
const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
/** 1 for Monday to 7 for Sunday. */
export const weekday = (day: string): number => new Date(`${day}T12:00:00`).getDay() || 7;

export const addLesson = (all: readonly ClassHour[], lesson: NewLesson, now: Date = new Date()): ClassHour[] => [...all, { ...tidy(lesson), ...dated(now) }];

export const editLesson = (all: readonly ClassHour[], id: string, lesson: NewLesson, now: Date = new Date()): ClassHour[] =>
  all.map((l) => (l.id === id ? { ...l, ...tidy(lesson), changedAt: now.toISOString() } : l));

export function weekPlan(all: readonly ClassHour[]): { day: number; lessons: ClassHour[] }[] {
  return [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, lessons: all.filter((l) => l.day === day).sort(byTime) })).filter((d) => d.lessons.length > 0);
}

export const lessonsOn = (all: readonly ClassHour[], day: string): ClassHour[] => all.filter((l) => l.day === weekday(day)).sort(byTime);

/** `back` is the first day after the holidays, or empty. */
const firstDay = (day: string, back: string) => (back > day ? back : day);

/** The next day after `today` with this subject, for homework that is due in the next lesson. */
export function nextLessonDay(all: readonly ClassHour[], subject: string, today: string, back = ''): string | null {
  const from = firstDay(dayAfter(today, 1), back);
  const days = new Set(all.filter((l) => same(l.subject, subject)).map((l) => l.day));
  for (let i = 0; i < 7; i++) if (days.has(weekday(dayAfter(from, i)))) return dayAfter(from, i);
  return null;
}

/** Today while lessons are left, else the next day with lessons. */
export function schoolDay(all: readonly ClassHour[], now: Date, back = ''): { date: string; lessons: ClassHour[] } | null {
  const today = dayKey(now);
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const from = firstDay(today, back);
  for (let i = 0; i <= 7; i++) {
    const date = dayAfter(from, i);
    const lessons = lessonsOn(all, date);
    if (lessons.length > 0 && (date > today || lessons.some((l) => l.end > time))) return { date, lessons };
  }
  return null;
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export function readTimetable(raw: unknown): ClassHour[] {
  const out = new Map<string, ClassHour>();
  for (const item of Array.isArray(raw) ? (raw as (Partial<ClassHour> | null)[]) : []) {
    if (!item || typeof item.id !== 'string' || typeof item.subject !== 'string' || !item.subject.trim()) continue;
    const { id, day, start, end, subject, room, createdAt, changedAt } = item;
    if (!Number.isInteger(day) || day! < 1 || day! > 7) continue;
    if (typeof start !== 'string' || typeof end !== 'string' || !CLOCK.test(start) || !CLOCK.test(end) || end <= start) continue;
    if (!isTime(createdAt) || !isTime(changedAt)) continue;
    out.set(id, { id, day: day!, start, end, subject, room: typeof room === 'string' ? room : '', createdAt, changedAt });
  }
  return byId([...out.values()]);
}

export const mergeTimetable = (mine: readonly ClassHour[], theirs: readonly ClassHour[], tombstones: Record<string, string>): ClassHour[] => mergeList(mine, theirs, tombstones, 'lesson');
