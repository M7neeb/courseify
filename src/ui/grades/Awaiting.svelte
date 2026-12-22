<script lang="ts">
  // Tests that were written and may be back by now: type the mark and it is saved with its subject,
  // day and test.
  import { dayKey } from '../../core/activity.ts';
  import { addMark, awaitingMark, parseMark, type MarkScale } from '../../core/grades.ts';
  import { changeMarks, grades, loadMarks } from '../../core/gradesStore.svelte.ts';
  import { changeTasks, homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { setDone, type Task } from '../../core/homework.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { subjectKey } from '../../core/subjects.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText } from '../homework/days.ts';
  import { taskName } from '../homework/plan.ts';
  import { withUnit } from './format.ts';
  import { t } from '../../i18n/i18n.ts';

  let { subject, limit = Infinity }: { subject?: string; limit?: number } = $props();
  void loadMarks().catch(() => {});
  void loadTasks().catch(() => {});

  const today = $derived(dayKey(new Date(clock.now)));
  const tests = $derived(grades.loaded ? awaitingMark(homework.tasks, grades.marks, today).filter((x) => !subject || subjectKey(x.subject || x.text) === subject).slice(-limit) : []);
  let typed = $state<Record<string, string>>({});
  let wrong = $state('');

  /** The scale this subject was marked in last, else any subject. */
  function scaleOf(task: Task): MarkScale {
    const newest = [...grades.marks].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return (newest.find((m) => subjectKey(m.subject) === subjectKey(task.subject)) ?? newest[0])?.scale ?? 'marks';
  }
  async function save(event: SubmitEvent, task: Task) {
    event.preventDefault();
    const scale = scaleOf(task);
    const value = parseMark(typed[task.id] ?? '', scale);
    if (value === null) {
      wrong = task.id;
      return;
    }
    const { id } = task;
    let made = '';
    await changeMarks((all) => {
      const next = addMark(all, { subject: task.subject || task.text, name: task.subject ? task.text : '', value, scale, weight: 1, date: task.due, test: id });
      made = next.at(-1)!.id;
      return next;
    });
    await changeTasks((all) => setDone(all, id, true));
    delete typed[id];
    showToast(t('grades.saved', { mark: withUnit(value, scale), test: taskName(task) }), { actionLabel: t('common.undo'), onAction: () => void changeMarks((all) => all.filter((m) => m.id !== made)) });
  }
  async function never({ id }: Task) {
    const set = (noMark: boolean) => changeTasks((all) => all.map((x) => { if (x.id !== id) return x; const { noMark: _, ...rest } = x; return { ...rest, ...(noMark ? { noMark: true } : {}), changedAt: new Date().toISOString() }; }));
    await set(true);
    showToast(t('grades.noMarkSaved'), { actionLabel: t('common.undo'), onAction: () => void set(false) });
  }
</script>

{#if tests.length > 0}
  <section class="cf-awaiting" aria-labelledby="awaiting" data-testid="awaiting">
    <h2 id="awaiting">{t('grades.back')}</h2>
    <ul>
      {#each tests as task (task.id)}
        <li>
          <form onsubmit={(e) => save(e, task)}>
            <span class="cf-task-text"><span>{taskName(task)}</span><span class="cf-muted cf-small">{t('grades.writtenOn', { day: dateText(task.due) })}</span></span>
            <input type="text" maxlength="8" autocomplete="off" aria-label={t('grades.markFor', { test: taskName(task) })} aria-invalid={wrong === task.id} placeholder={t(`grades.example.${scaleOf(task)}`)} bind:value={typed[task.id]} oninput={() => (wrong = '')} />
            <button type="submit" class="cf-btn cf-btn-primary" disabled={!typed[task.id]?.trim()}>{t('common.save')}</button>
            <button type="button" class="cf-link" aria-label={t('grades.noMarkLabel', { test: taskName(task) })} onclick={() => never(task)}>{t('grades.noMark')}</button>
          </form>
          {#if wrong === task.id}<p class="cf-gradeform-wrong" role="alert">{t(`grades.wrong.${scaleOf(task)}`)}</p>{/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
