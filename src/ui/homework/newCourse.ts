import { handOver, type CreateStart } from '../../core/createHandoff.ts';
import type { Task } from '../../core/homework.ts';
import { schoolCourses } from '../../core/schoolStore.svelte.ts';
import { navigate } from '../../core/state.svelte.ts';
import { subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
import { subjectIn, subjectKey } from '../../core/subjects.ts';
import { t } from '../../i18n/i18n.ts';
import { dateText } from './days.ts';

/** Opens "Create a course" with what is known about the test, so nobody has to type it again. */
export function newCourseFor(task: Task, topic = task.text || task.subject, more: Partial<CreateStart> = {}): void {
  const notes = subjectNotes.notes.filter((n) => n.test === task.id).map((n) => n.text);
  const room = task.subject ? schoolCourses().find((c) => subjectIn(c.name, [{ key: subjectKey(task.subject), name: task.subject }])) : undefined;
  handOver({
    topic,
    subject: task.subject,
    examDetails: [t('testplan.examOn', { day: dateText(task.due) }), ...notes].join('\n'),
    context: room ? t('testplan.roomHas', { items: [...new Set(room.items.map((x) => x.name))].slice(0, 40).join(', ') }) : '',
    ...more
  });
  navigate({ name: 'prompt' });
}
