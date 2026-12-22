// What the app knows about one subject right now.

import { dayKey } from '../../core/activity.ts';
import { courseFor } from '../../core/courseMatch.ts';
import { subjectList, type Subject } from '../../core/grades.ts';
import { grades } from '../../core/gradesStore.svelte.ts';
import { dayAfter, type Task } from '../../core/homework.ts';
import { homework } from '../../core/homeworkStore.svelte.ts';
import { timeOf } from '../../core/school/text.ts';
import type { SchoolLesson } from '../../core/school/types.ts';
import { activeCourses, app } from '../../core/state.svelte.ts';
import { spanStart, subjectKey, type SubjectInfo } from '../../core/subjects.ts';
import type { Course } from '../../core/types.ts';
import { schoolOn } from '../../ui/calendar/day.ts';

export interface AboutSubject extends SubjectInfo {
  /** One for each scale it has marks in. */
  marks: Subject[];
  next: SchoolLesson | null;
  homework: Task[];
  tests: Task[];
  course: Course | null;
}

export function aboutSubject({ key, name }: SubjectInfo, now: Date): AboutSubject {
  const today = dayKey(now);
  const time = timeOf(now);
  const open = homework.tasks.filter((x) => !x.done && subjectKey(x.subject) === key).sort((a, b) => a.due.localeCompare(b.due));
  const from = spanStart(app.settings.gradeSpan, today);
  let next: SchoolLesson | null = null;
  for (let i = 0; i < 21 && !next; i++) {
    const day = dayAfter(today, i);
    next = schoolOn(day, today).find((l) => l.state !== 'cancelled' && subjectKey(l.subject) === key && (i > 0 || l.end > time)) ?? null;
  }
  const tests = open.filter((x) => x.kind === 'test' && x.due >= today);
  // The course picked for a test says it best, else the one with the subject's name.
  const planned = tests.map((x) => x.study?.courseId).find(Boolean);
  const courses = activeCourses();
  return { key, name, marks: subjectList(grades.marks.filter((m) => subjectKey(m.subject) === key && m.date >= from), app.settings.written), next, homework: open.filter((x) => x.kind === 'homework'), tests, course: courses.find((c) => c.id === planned) ?? courseFor(name, courses) };
}
