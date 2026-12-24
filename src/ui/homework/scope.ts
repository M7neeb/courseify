// What could come up in a test, out of everything on this device.

import { testScope, type Scope, type ScopeTopic } from '../../core/examScope.ts';
import { coursesFor } from '../../core/courseMatch.ts';
import { alike } from '../../core/examScope.ts';
import { homework } from '../../core/homeworkStore.svelte.ts';
import { notePages } from '../../core/pagesStore.svelte.ts';
import { fetchedAll, schoolCourses, schoolNews } from '../../core/schoolStore.svelte.ts';
import { sheets } from '../../core/sheetsStore.svelte.ts';
import { activeCourses, displayTitle } from '../../core/state.svelte.ts';
import { subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
import type { Task } from '../../core/types.ts';
import { topicsOf } from './plan.ts';

export const scopeOf = (task: Task): Scope =>
  testScope({
    test: task,
    tasks: homework.tasks,
    notes: subjectNotes.notes,
    news: schoolNews(),
    rooms: schoolCourses(),
    lessons: fetchedAll(),
    pages: notePages.pages,
    sheets: sheets.list,
    courses: coursesFor(task, activeCourses()).slice(0, 3).map((c) => ({ id: c.id, title: displayTitle(c), units: c.modules }))
  });

export const isSkipped = (task: Task, name: string): boolean => (task.skipped ?? []).some((x) => alike(x, name));

/** What was found and is neither in the plan nor turned down. */
export function newFinds(task: Task, scope: Scope = scopeOf(task)): ScopeTopic[] {
  const has = topicsOf(task).map((x) => x.name);
  return scope.topics.filter((x) => !x.before && !x.not && !has.some((name) => alike(name, x.name)) && !isSkipped(task, x.name));
}

/** Topics worth showing for a test nobody has picked any for yet. */
export const openFinds = (task: Task): ScopeTopic[] => {
  if (task.study || task.topics) return [];
  const topics = scopeOf(task).topics.filter((x) => !x.before && !x.not);
  return topics.length > 1 ? topics : [];
};
