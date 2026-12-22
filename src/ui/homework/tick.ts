import { setDone, type Task } from '../../core/homework.ts';
import { changeTasks } from '../../core/homeworkStore.svelte.ts';
import { startMark } from '../../core/gradesStore.svelte.ts';
import { navigate, showToast } from '../../core/state.svelte.ts';
import { t } from '../../i18n/i18n.ts';

export function enterMark(task: Task): void {
  startMark({ subject: task.subject, name: task.text, date: task.due, test: task.id });
  navigate({ name: 'grades' });
}

/** Ticks a task off or back on, with a way to take it back. */
export async function tickTask(task: Task, done: boolean): Promise<void> {
  const { id, kind } = task;
  await changeTasks((all) => setDone(all, id, done));
  if (!done) return;
  if (kind === 'test') showToast(t('homework.testDone'), { actionLabel: t('homework.enterMark'), onAction: () => enterMark(task) });
  else showToast(t('homework.ticked'), { actionLabel: t('common.undo'), onAction: () => void tickTask(task, false) });
}
