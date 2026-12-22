<script lang="ts">
  // Homework and tests, sorted by the day they are due.
  import { daysBetween } from '../../core/goals.ts';
  import { dayKey } from '../../core/activity.ts';
  import { addTask, editTask, groupTasks, tasksIcs, touchTasks, type NewTask, type Task } from '../../core/homework.ts';
  import { bringBackTask, changeTasks, homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { downloadFile } from '../../core/download.ts';
  import { navigate, showToast } from '../../core/state.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText, dayName } from '../../ui/homework/days.ts';
  import TaskLine from '../../ui/homework/TaskLine.svelte';
  import { allPlans, taskName } from '../../ui/homework/plan.ts';
  import { enterMark } from '../../ui/homework/tick.ts';
  import TaskForm from '../../ui/homework/TaskForm.svelte';
  import Awaiting from '../../ui/grades/Awaiting.svelte';
  import RowButton from '../../ui/RowButton.svelte';
  import { t } from '../../i18n/i18n.ts';

  let blocked = $state(false);
  void loadTasks().catch(() => (blocked = true));

  const today = $derived(dayKey(new Date(clock.now)));
  /** How far the learning for each test has come. */
  const ready = $derived(new Map(allPlans(homework.tasks, today).map((p) => [p.key, p.plan.ready])));
  const groups = $derived(groupTasks(homework.tasks, today));
  const open = $derived(groups.late.length + groups.days.length);
  let adding = $state(false);
  let editing = $state('');

  async function add(task: NewTask) {
    // First, or the form closes with the first task and forgets the subject.
    adding = true;
    let id = '';
    await changeTasks((all) => {
      const next = addTask(all, task);
      id = next.at(-1)?.id ?? '';
      return next;
    });
    const text = t('homework.added', { day: dayName(task.due, today) });
    if (id && task.kind === 'test' && task.due >= today) showToast(text, { actionLabel: t('testplan.open'), onAction: () => navigate({ name: 'homework', plan: id }) });
    else showToast(text);
  }
  async function save(id: string, task: NewTask) {
    await changeTasks((all) => editTask(all, id, task));
    editing = '';
  }
  async function remove(task: Task) {
    const copy = $state.snapshot(task) as Task;
    editing = '';
    await changeTasks((all) => all.filter((x) => x.id !== copy.id));
    showToast(t('homework.deleted'), { actionLabel: t('common.undo'), onAction: () => void bringBackTask(copy) });
  }
  const calendar = $derived(tasksIcs(homework.tasks, today, (x) => [x.kind === 'test' ? t('homework.kind.test') : '', x.subject, x.text].filter(Boolean).join(': ')));

  async function clearDone() {
    const copies = $state.snapshot(groups.done) as Task[];
    await changeTasks((all) => all.filter((x) => !x.done));
    showToast(t('homework.cleared'), { actionLabel: t('common.undo'), onAction: () => void changeTasks((all) => [...all, ...touchTasks(copies)]) });
  }
</script>

{#snippet line(task: Task, when?: string)}
  <li>
    {#if editing === task.id}
      <TaskForm {task} onSave={(next) => save(task.id, next)} onCancel={() => (editing = '')} onDelete={() => remove(task)} />
    {:else}
      <TaskLine {task} {when}>
        {#if ready.has(task.id) && !task.done}<span class="cf-task-ready"><span class="cf-progress" role="progressbar" aria-valuenow={ready.get(task.id)} aria-valuemin="0" aria-valuemax="100" aria-label={t('plan.readiness')}><span style:width={ready.get(task.id) + '%'}></span></span>{t('testplan.ready', { n: ready.get(task.id)! })}</span>{/if}
        <span class="cf-grades-do">
          {#if task.kind === 'test' && !task.done && task.due >= today}<a class="cf-link" href="#/homework/plan/{encodeURIComponent(task.id)}" aria-label={t('testplan.openFor', { test: taskName(task) })}>{t('testplan.link')}</a>{/if}
          {#if task.kind === 'test' && (task.done || task.due < today)}<button type="button" class="cf-link" onclick={() => enterMark(task)}>{t('homework.enterMark')}</button>
          {:else}<RowButton icon="edit" label={t('mycards.editLabel', { card: task.text || task.subject })} onclick={() => (editing = task.id)} />{/if}
        </span>
      </TaskLine>
    {/if}
  </li>
{/snippet}

<section class="stack cf-homework cf-agenda">
  <div class="page-head">
    <div class="page-title-group">
      <h1>{t('homework.title')}</h1>
    </div>
  </div>

  {#if blocked}
    <p role="alert">{t('homework.blocked')}</p>
  {:else if homework.loaded}
    {#if homework.tasks.length > 0 && !adding}
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={() => (adding = true)}>{t('homework.new')}</button></div>
    {:else}
      <TaskForm onSave={add} onCancel={homework.tasks.length > 0 ? () => (adding = false) : undefined} />
    {/if}

    <Awaiting />
    {#if groups.late.length > 0}
      <section class="cf-homework-day" aria-labelledby="homework-late">
        <h2 id="homework-late" class="late">{t('homework.late')}</h2>
        <ul class="cf-tasklist">{#each groups.late as task (task.id)}{@render line(task, dayName(task.due, today))}{/each}</ul>
      </section>
    {/if}
    {#each groups.days as day (day.due)}
      <section class="cf-homework-day" aria-labelledby="homework-{day.due}">
        <div class="cf-agenda-day"><h2 id="homework-{day.due}">{dayName(day.due, today)}</h2>{#if daysBetween(today, day.due) > 1}<span>{t('testplan.days', { n: daysBetween(today, day.due) })}</span>{/if}</div>
        <ul class="cf-tasklist">{#each day.tasks as task (task.id)}{@render line(task)}{/each}</ul>
      </section>
    {/each}
    {#if calendar}
      <div class="cf-homework-calendar">
        <button type="button" class="cf-link" onclick={() => calendar && downloadFile('courseify-homework.ics', calendar, 'text/calendar;charset=utf-8')}>{t('homework.calendar')}</button>
        <p class="muted small">{t('homework.calendarHint')}</p>
      </div>
    {/if}
    {#if open === 0 && groups.done.length > 0}<p class="muted">{t('homework.nothing')}</p>{/if}

    {#if groups.done.length > 0}
      <details class="cf-grades-next cf-homework-done">
        <summary>{t('homework.done', { n: groups.done.length })}</summary>
        <ul>{#each groups.done as task (task.id)}{@render line(task, dateText(task.due))}{/each}</ul>
        <button type="button" class="cf-link" onclick={clearDone}>{t('homework.clear')}</button>
      </details>
    {/if}
  {/if}
</section>
