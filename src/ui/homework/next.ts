import { dayKey } from '../../core/activity.ts';
import { dayAfter } from '../../core/homework.ts';
import { fetchedLessons } from '../../core/schoolStore.svelte.ts';
import { app } from '../../core/state.svelte.ts';
import { subjectKey } from '../../core/subjects.ts';
import { nextLessonDay } from '../../core/timetable.ts';
import { timetable } from '../../core/timetableStore.svelte.ts';

/** The day of the next lesson in a subject, from the school app or the learner's own timetable. */
export function nextLessonOf(subject: string, now = new Date()): string | null {
  const today = dayKey(now);
  const key = subjectKey(subject);
  for (let i = 1; key && i <= 21; i++) {
    const day = dayAfter(today, i);
    if (fetchedLessons(day)?.some((l) => l.state !== 'cancelled' && subjectKey(l.subject) === key)) return day;
  }
  return nextLessonDay(timetable.hours, subject, today, app.settings.schoolBack);
}
