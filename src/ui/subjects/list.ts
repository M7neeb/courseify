// The learner's subjects, from everything the app knows: the school app, the timetable, homework,
// tests and marks. Nobody has to type a list.

import { grades, loadMarks } from '../../core/gradesStore.svelte.ts';
import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
import { fetchedSubjects, loadSchool } from '../../core/schoolStore.svelte.ts';
import { subjectsOf, type SubjectInfo } from '../../core/subjects.ts';
import { loadTimetable, timetable } from '../../core/timetableStore.svelte.ts';

/** Without storage the list is simply empty. */
export function loadSubjects(): void {
  for (const load of [loadMarks, loadTasks, loadTimetable, loadSchool]) void load().catch(() => {});
}

export const allSubjects = (): SubjectInfo[] => subjectsOf([...fetchedSubjects(), ...timetable.hours, ...homework.tasks, ...grades.marks].map((x) => x.subject));
