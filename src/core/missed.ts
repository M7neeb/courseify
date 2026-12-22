// What was missed at school: the lessons that fell into an absence, one entry for each subject.

import { dayAfter } from './homework.ts';
import type { SchoolAbsence, SchoolLesson } from './school/types.ts';
import { subjectKey } from './subjects.ts';

/** Older than this has been caught up on, or never will be. */
const DAYS = 14;

export interface Missed {
  /** The id its homework gets, so it is offered once. */
  id: string;
  subject: string;
  /** Oldest first. */
  days: string[];
}

const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function missedLessons(absences: readonly SchoolAbsence[], lessonsOn: (day: string) => readonly SchoolLesson[], today: string): Missed[] {
  const out = new Map<string, Missed>();
  const since = dayAfter(today, -DAYS);
  for (let day = since; day <= today; day = dayAfter(day)) {
    const away = absences.filter((a) => a.day <= day && (a.end ?? a.day) >= day);
    if (away.length === 0) continue;
    for (const l of lessonsOn(day)) {
      if (l.state === 'cancelled') continue;
      const [from, to] = [minutes(l.start), minutes(l.end)];
      const gone = away.reduce((n, a) => {
        const start = a.day === day && a.start ? minutes(a.start) : 0;
        const end = (a.end ?? a.day) === day && a.endTime ? minutes(a.endTime) : 1440;
        return n + Math.max(0, Math.min(to, end) - Math.max(from, start));
      }, 0);
      // Ten minutes late is nothing to catch up on.
      if (gone * 2 < to - from) continue;
      const key = subjectKey(l.subject);
      const one = out.get(key) ?? { id: '', subject: l.subject, days: [] };
      if (!one.days.includes(day)) one.days.push(day);
      out.set(key, one);
    }
  }
  // Another absence in the same subject is a new one to catch up on.
  return [...out].map(([key, x]) => ({ ...x, id: `missed-${key}-${x.days.at(-1)}` }));
}
