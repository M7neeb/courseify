// What is different from the usual timetable in the next days: later starts, earlier ends, lessons that are off.

import type { SchoolLesson } from './school/types.ts';

export interface DayChange {
  day: string;
  /** Nothing takes place at all. */
  off: boolean;
  starts?: { now: string; usual: string };
  ends?: { now: string; usual: string };
  cancelled: SchoolLesson[];
  changed: SchoolLesson[];
}

export function dayChange(day: string, lessons: readonly SchoolLesson[]): DayChange | null {
  const cancelled = lessons.filter((l) => l.state === 'cancelled');
  const changed = lessons.filter((l) => l.state === 'changed');
  if (cancelled.length + changed.length === 0) return null;
  const on = lessons.filter((l) => l.state !== 'cancelled');
  if (on.length === 0) return { day, off: true, cancelled, changed };
  const first = (list: readonly SchoolLesson[]) => list.reduce((m, l) => (l.start < m ? l.start : m), '99');
  const last = (list: readonly SchoolLesson[]) => list.reduce((m, l) => (l.end > m ? l.end : m), '');
  const [start, usualStart, end, usualEnd] = [first(on), first(lessons), last(on), last(lessons)];
  return { day, off: false, cancelled, changed, ...(start > usualStart ? { starts: { now: start, usual: usualStart } } : {}), ...(end < usualEnd ? { ends: { now: end, usual: usualEnd } } : {}) };
}

/** `lessonsOn` gives a day's lessons. What is already over today is left out. */
export function schoolChanges(days: readonly string[], lessonsOn: (day: string) => readonly SchoolLesson[], today: string, time: string): DayChange[] {
  return days.flatMap((day) => {
    const change = dayChange(day, lessonsOn(day));
    if (!change || day !== today) return change ?? [];
    const left = (l: SchoolLesson) => l.end > time;
    const { starts, ...rest } = change;
    const now = { ...rest, ...(starts && starts.now > time ? { starts } : {}), cancelled: change.cancelled.filter(left), changed: change.changed.filter(left) };
    return now.cancelled.length + now.changed.length + (now.starts ? 1 : 0) > 0 ? now : [];
  });
}
