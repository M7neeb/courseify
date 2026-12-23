<script lang="ts">
  // Homework and tests, sorted by the day they are due.
  import { daysBetween } from '../../core/goals.ts';
  import { dayKey } from '../../core/activity.ts';
  import { addTask, editTask, groupTasks, tasksIcs, touchTasks, type NewTask, type Task, type TaskGroups } from '../../core/homework.ts';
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
  import { subjectKey } from '../../core/subjects.ts';
  import { subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let blocked = $state(false);
  void loadTasks().catch(() => (blocked = true));

  const today = $derived(dayKey(new Date(clock.now)));
  /** How far the learning for each test has come. */
  const ready = $derived(new Map(allPlans(homework.tasks, today).map((p) => [p.key, p.plan.ready])));
  /** The subject the list is narrowed down to. */
  let only = $state('');
  const subjects = $derived.by(() => {
    const found = new Map<string, { name: string; n: number }>();
    for (const x of homework.tasks) if (!x.done && x.subject && (x.due >= today || x.kind === 'homework')) found.set(subjectKey(x.subject), { name: x.subject, n: (found.get(subjectKey(x.subject))?.n ?? 0) + 1 });
    return [...found].map(([key, x]) => ({ key, ...x })).sort((a, b) => b.n - a.n);
  });
  const openCount = $derived(subjects.reduce((n, s) => n + s.n, 0));
  const MANY = 6;
  // Ticking off the last one of a subject shows all the others again.
  const filter = $derived(subjects.some((s) => s.key === only) ? only : '');
  const groups = $derived(groupTasks(filter ? homework.tasks.filter((x) => subjectKey(x.subject) === filter) : homework.tasks, today));
  /** What is far off is folded away, unless it is only a little. */
  const FAR = 14;
  const split = $derived.by(() => {
    const far = groups.days.filter((d) => daysBetween(today, d.due) > FAR);
    return far.length < 3 ? { near: groups.days, far: [] } : { near: groups.days.filter((d) => !far.includes(d)), far };
  });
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

{#snippet day(d: TaskGroups['days'][number])}
  <section class="cf-homework-day" aria-labelledby="homework-{d.due}">
    <div class="cf-agenda-day"><h2 id="homework-{d.due}">{dayName(d.due, today)}</h2>{#if daysBetween(today, d.due) > 1}<span>{t('testplan.days', { n: daysBetween(today, d.due) })}</span>{/if}</div>
    <ul class="cf-tasklist">{#each d.tasks as task (task.id)}{@render line(task)}{/each}</ul>
  </section>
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
    {#if subjects.length > 1 && openCount >= MANY}
      <div class="cf-note-filter" role="group" aria-label={t('homework.filter')}>
        <button type="button" aria-pressed={filter === ''} onclick={() => (only = '')}>{t('snotes.all')} <span>{openCount}</span></button>
        {#each subjects as s (s.key)}<button type="button" style={subjectColor(s.name)} aria-pressed={filter === s.key} onclick={() => (only = only === s.key ? '' : s.key)}><span class="cf-dot" aria-hidden="true"></span>{s.name} <span>{s.n}</span></button>{/each}
      </div>
    {/if}
    {#if groups.late.length > 0}
      <section class="cf-homework-day" aria-labelledby="homework-late">
        <h2 id="homework-late" class="late">{t('homework.late')}</h2>
        <ul class="cf-tasklist">{#each groups.late as task (task.id)}{@render line(task, dayName(task.due, today))}{/each}</ul>
      </section>
    {/if}
    {#each split.near as d (d.due)}{@render day(d)}{/each}
    {#if split.far.length > 0}
      <details class="cf-grades-next cf-later">
        <summary>{t('homework.later', { day: dateText(split.far[0]!.due), n: split.far.reduce((n, d) => n + d.tasks.length, 0) })}</summary>
        {#each split.far as d (d.due)}{@render day(d)}{/each}
      </details>
    {/if}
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
