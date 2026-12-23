<script lang="ts">
  // The calendar: a month or a week, the picked day next to it, and how the tests are coming along.
  import { tick, untrack } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { downloadFile } from '../../core/download.ts';
  import { addEvent, editEvent, eventLines, skipDay, studyLines, unskipDay, type CalendarEvent, type EventOn, type NewEvent } from '../../core/events.ts';
  import { bringBackEvent, calendar, changeEvents, loadEvents } from '../../core/eventsStore.svelte.ts';
  import { weekStart } from '../../core/goals.ts';
  import { addTask, dayAfter, editTask, icsFile, taskLines, type NewTask, type Task } from '../../core/homework.ts';
  import { bringBackTask, changeTasks, homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { app, showToast, updateSettings } from '../../core/state.svelte.ts';
  import { dayMinutes } from '../../core/studyPlan.ts';
  import { loadTimetable } from '../../core/timetableStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dayInfo, duration, longDay, plannedName, weekText, type DayInfo } from '../../ui/calendar/day.ts';
  import { timedDay } from '../../ui/calendar/times.ts';
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { isFetched } from '../../core/schoolStore.svelte.ts';
  import type { Block } from '../../ui/school/blocks.ts';
  import SchoolStatus from '../../ui/school/SchoolStatus.svelte';
  import WeekGrid from '../../ui/school/WeekGrid.svelte';
  import { subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { dayName } from '../../ui/homework/days.ts';
  import { allPlans, taskName, whenText, type Planned } from '../../ui/homework/plan.ts';
  import TaskForm from '../../ui/homework/TaskForm.svelte';
  import DayList from './DayList.svelte';
  import DayPanel from './DayPanel.svelte';
  import EventForm from './EventForm.svelte';
  import Layers from './Layers.svelte';
  import LessonCard from '../../ui/school/LessonCard.svelte';
  import MonthGrid from './MonthGrid.svelte';
  import StudyTime from './StudyTime.svelte';
  import { motionMs } from '../../ui/motion.ts';
  import { t } from '../../i18n/i18n.ts';

  let { day: asked }: { day?: string } = $props();

  let blocked = $state(false);
  let loaded = $state(false);
  void Promise.all([loadEvents(), loadTasks(), loadTimetable()]).then(() => (loaded = true)).catch(() => (blocked = true));

  const today = $derived(dayKey(new Date(clock.now)));
  let picked = $state(untrack(() => asked ?? dayKey(new Date())));
  /** Any day in the month on screen. */
  let page = $state(untrack(() => asked ?? dayKey(new Date())));
  const view = $derived(app.settings.calendarView);

  const plans = $derived(allPlans(homework.tasks, today));
  const info = (day: string) => dayInfo(day, today, plans);
  const month = $derived(page.slice(0, 7));
  const monthOnly = $derived(new Date(`${month}-15T12:00:00`).toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { month: 'long' }));
  const first = $derived(weekStart(view === 'week' ? page : `${month}-01`));
  /** Month and list: what is behind the learner is left out of the list, and it always shows three weeks. */
  const LIST = 21;
  const grid = $derived.by(() => {
    if (view === 'list') {
      const start = month === today.slice(0, 7) ? today : `${month}-01`;
      const out: DayInfo[] = [];
      for (let day = start; day.slice(0, 7) === month || out.length < LIST; day = dayAfter(day)) out.push(info(day));
      return out;
    }
    const weeks = view === 'week' ? 1 : [4, 5, 6].find((n) => dayAfter(first, n * 7).slice(0, 7) > month)!;
    return Array.from({ length: weeks * 7 }, (_, i) => info(dayAfter(first, i)));
  });
  const shown = $derived(info(picked));

  /** The day that is unfolded in the list. */
  let unfolded = $state(untrack(() => asked ?? ''));
  function unfold(day: string) {
    if (day) pick(day);
    unfolded = day;
    form = null;
  }

  function pick(day: string) {
    picked = day;
    unfolded = day;
    page = day;
    form = null;
    // Coming back from a lesson opens the same day again.
    history.replaceState(history.state, '', `#/calendar/${day}`);
  }
  function turn(by: number) {
    if (view === 'week') return pick(dayAfter(picked, by * 7));
    const [y, m] = month.split('-').map(Number) as [number, number];
    page = dayKey(new Date(y, m - 1 + by, 1, 12));
  }
  let sheet = $state<HTMLElement>();
  async function keys(event: KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!by) return;
    event.preventDefault();
    pick(dayAfter(picked, by));
    await tick();
    sheet?.querySelector<HTMLElement>(`[data-day='${picked}']`)?.focus();
  }
  const tabDay = $derived(grid.some((d) => d.day === picked) ? picked : grid.find((d) => d.day.startsWith(month))!.day);

  // A swipe turns the page. Up and down still scrolls.
  let from: { x: number; y: number } | null = null;
  const touch = (e: TouchEvent) => (from = e.touches.length === 1 ? { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY } : null);
  function release(e: TouchEvent) {
    const end = e.changedTouches[0];
    if (!from || !end || view === 'list') return;
    const [x, y] = [end.clientX - from.x, end.clientY - from.y];
    from = null;
    if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 2) turn(x < 0 ? 1 : -1);
  }

  // ---------- changing things ----------

  type Form = { kind: 'event'; on?: EventOn; start?: string } | { kind: 'task'; task?: Task } | { kind: 'lesson'; lesson: SchoolLesson };
  let form = $state.raw<Form | null>(null);
  let panel = $state<HTMLElement>();
  async function open(next: Form) {
    form = next;
    await tick();
    panel?.querySelector('form, .cf-lesson-open')?.scrollIntoView({ block: 'nearest', behavior: motionMs(1) ? 'smooth' : 'auto' });
  }
  /** A block of the week: a lesson and an own entry open, anything else shows its day. */
  async function openBlock(block: Block, { day, school, events }: DayInfo) {
    pick(day);
    const lesson = block.kind === 'lesson' ? school[Number(block.key.slice(1))] : undefined;
    const own = block.kind === 'event' ? events.find((x) => `e${x.event.id}` === block.key && !isFetched(x.event)) : undefined;
    if (lesson) return open({ kind: 'lesson', lesson });
    if (own) return open({ kind: 'event', on: own });
    await tick();
    panel?.scrollIntoView({ block: 'nearest', behavior: motionMs(1) ? 'smooth' : 'auto' });
  }
  async function openTime(day: string, start: string) {
    pick(day);
    await open({ kind: 'event', start });
  }

  async function saveEvent(event: NewEvent) {
    const id = form?.kind === 'event' ? form.on?.event.id : undefined;
    await changeEvents((all) => (id ? editEvent(all, id, event) : addEvent(all, event)));
    pick(event.date);
    if (!id) showToast(t('homework.added', { day: dayName(event.date, today) }));
  }
  async function removeEvent(event: CalendarEvent) {
    const copy = $state.snapshot(event) as CalendarEvent;
    form = null;
    await changeEvents((all) => all.filter((x) => x.id !== copy.id));
    showToast(t('homework.deleted'), { actionLabel: t('common.undo'), onAction: () => void bringBackEvent(copy) });
  }
  async function removeOne({ event: { id }, first: start }: EventOn) {
    form = null;
    await changeEvents((all) => skipDay(all, id, start));
    showToast(t('homework.deleted'), { actionLabel: t('common.undo'), onAction: () => void changeEvents((all) => unskipDay(all, id, start)) });
  }
  async function saveTask(task: NewTask) {
    const id = form?.kind === 'task' ? form.task?.id : undefined;
    await changeTasks((all) => (id ? editTask(all, id, task) : addTask(all, task)));
    pick(task.due);
    if (!id) showToast(t('homework.added', { day: dayName(task.due, today) }));
  }
  async function removeTask(task: Task) {
    const copy = $state.snapshot(task) as Task;
    form = null;
    await changeTasks((all) => all.filter((x) => x.id !== copy.id));
    showToast(t('homework.deleted'), { actionLabel: t('common.undo'), onAction: () => void bringBackTask(copy) });
  }

  // ---------- tests ----------

  const loose = $derived(homework.tasks.filter((x) => x.kind === 'test' && !x.done && x.due >= today && !plans.some((p) => p.key === x.id)).sort((a, b) => a.due.localeCompare(b.due)));
  function pace(p: Planned): string {
    const days = p.plan.days.filter((d) => d.steps.length > 0);
    if (days.length === 0) return '';
    const minutes = days.reduce((n, d) => n + dayMinutes(d), 0) / days.length;
    return days.length === 1 ? t('calendar.paceOne', { time: duration(minutes) }) : t('calendar.pace', { time: duration(minutes), n: days.length });
  }

  /** Two weeks of learning at its times; further ahead the plan still changes. */
  const studyBlocks = () => Array.from({ length: 14 }, (_, i) => dayAfter(today, i)).flatMap((day) => {
    const plan = timedDay(info(day), today, clock.now);
    return plan.entries.flatMap((e) => {
      const work = e.kind === 'work' ? plan.work.get(e.key) : undefined;
      return e.kind === 'work' && work && 'study' in work ? [{ id: `${e.key}-${e.from}`, day, from: e.from, to: e.to, title: t('calendar.learnFor', { test: plannedName(work.study.planned) }) }] : [];
    });
  });
  const file = $derived.by(() => {
    const all = [...taskLines(homework.tasks, today, (x) => [x.kind === 'test' ? t('homework.kind.test') : '', x.subject, x.text].filter(Boolean).join(': ')), ...eventLines(calendar.events, today), ...studyLines(studyBlocks())];
    return all.length > 0 ? icsFile(all) : null;
  });
</script>

{#snippet day()}
  <section class="cf-cal-day" aria-labelledby="calendar-day" bind:this={panel} data-testid="calendar-day">
    <h2 id="calendar-day">{longDay(picked)}</h2>
    {#if form?.kind === 'event'}
      {@const on = form.on}
      <EventForm event={on?.event} day={picked} start={form.start} onSave={saveEvent} onCancel={() => (form = null)} onDelete={on ? () => removeEvent(on.event) : undefined} onSkip={on?.event.repeat ? () => removeOne(on) : undefined} />
    {:else if form?.kind === 'task'}
      {@const task = form.task}
      <TaskForm {task} day={picked} onSave={saveTask} onCancel={() => (form = null)} onDelete={task ? () => removeTask(task) : undefined} />
    {:else}
      {#if form?.kind === 'lesson'}
        {@const { lesson } = form}
        {#key lesson}<LessonCard {lesson} onTask={(task) => open({ kind: 'task', task })} onClose={() => (form = null)} />{/key}
      {/if}
      <DayPanel info={shown} {today} onEvent={(on) => open({ kind: 'event', on })} onTask={(task) => open({ kind: 'task', task })} onLesson={(lesson) => open({ kind: 'lesson', lesson })} />
      <div class="cf-actions">
        <button type="button" class="cf-btn cf-btn-primary" onclick={() => open({ kind: 'event' })}>{t('calendar.addEvent')}</button>
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => open({ kind: 'task' })}>{t('calendar.addTask')}</button>
      </div>
    {/if}
  </section>
{/snippet}

<section class="stack cf-homework cf-calendar">
  {#if blocked}
    <h1>{t('calendar.title')}</h1>
    <p role="alert">{t('calendar.blocked')}</p>
  {:else if loaded}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="cf-cal-sheet" bind:this={sheet} ontouchstart={touch} ontouchend={release}>
      <header class="cf-cal-bar">
        <h1 aria-live="polite"><span class="sr-only">{t('calendar.title')}: </span>{#if view === 'week'}{weekText(first)}{:else}{monthOnly}{' '}<span class="cf-cal-year">{month.slice(0, 4)}</span>{/if}</h1>
        <div class="cf-cal-turn">
          <button type="button" class="cf-btn cf-btn-ghost" onclick={() => turn(-1)} aria-label={t(view === 'week' ? 'calendar.prevWeek' : 'calendar.prevMonth')}><span aria-hidden="true">‹</span></button>
          {#if picked !== today || !grid.some((d) => d.day === today)}<button type="button" class="cf-btn cf-btn-ghost" onclick={() => pick(today)}>{t('homework.today')}</button>{/if}
          <button type="button" class="cf-btn cf-btn-ghost" onclick={() => turn(1)} aria-label={t(view === 'week' ? 'calendar.nextWeek' : 'calendar.nextMonth')}><span aria-hidden="true">›</span></button>
        </div>
        <div class="cf-cal-views" role="group" aria-label={t('calendar.view')}>
          {#each ['month', 'week', 'list'] as const as v (v)}
            <button type="button" aria-pressed={view === v} onclick={() => { page = picked; void updateSettings({ calendarView: v }); }}>{t(`calendar.view.${v}`)}</button>
          {/each}
        </div>
      </header>
      <Layers />

      {#if view === 'month'}<MonthGrid days={grid} {month} {today} {picked} {tabDay} onDay={pick} onkeydown={keys} />
      {:else if view === 'week'}<WeekGrid days={grid} {today} {picked} onDay={pick} onBlock={openBlock} onTime={openTime} />
      {:else}
        <DayList days={grid} {today} open={unfolded} onDay={unfold}>{@render day()}</DayList>
        {#if grid.at(-1)!.day.slice(0, 7) === month}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => { turn(1); sheet?.scrollIntoView(); }}>{t('calendar.nextMonth')}</button>{/if}
      {/if}
    </div>

    <div class="cf-cal-below">
      {#if view !== 'list'}{@render day()}{/if}

      <div>
        <section class="cf-cal-tests" aria-labelledby="calendar-tests">
          <h2 id="calendar-tests">{t('calendar.tests')}</h2>
          {#if plans.length + loose.length === 0}<p class="cf-muted">{t('calendar.noTests')}</p>{/if}
          <ul>
            {#each plans as p (p.key)}
              <li style={subjectColor(p.task?.subject || p.course?.subject || plannedName(p))}>
                <span class="cf-task-text">
                  <span><strong>{plannedName(p)}</strong></span>
                  <span class="cf-muted cf-small">{[whenText(p.due, today), t('testplan.ready', { n: p.plan.ready }), pace(p)].filter(Boolean).join(', ')}</span>
                </span>
                <a class="cf-link" href={p.task ? `#/homework/plan/${encodeURIComponent(p.task.id)}` : `#/course/${encodeURIComponent(p.course?.id ?? '')}`} aria-label={t('testplan.openFor', { test: plannedName(p) })}>{t(p.task ? 'testplan.link' : 'calendar.course')}</a>
              </li>
            {/each}
            {#each loose as task (task.id)}
              <li style={subjectColor(task.subject || task.text)}>
                <span class="cf-task-text"><span><strong>{taskName(task)}</strong></span><span class="cf-muted cf-small">{whenText(task.due, today)}. {t('topics.off')}</span></span>
                <a class="cf-link" href="#/homework/plan/{encodeURIComponent(task.id)}" aria-label={t('testplan.openFor', { test: taskName(task) })}>{t('testplan.link')}</a>
              </li>
            {/each}
          </ul>
        </section>
        <StudyTime />
      </div>
    </div>
    <SchoolStatus />
    {#if file}
      <div class="cf-homework-calendar">
        <button type="button" class="cf-link" onclick={() => file && downloadFile('courseify-calendar.ics', file, 'text/calendar;charset=utf-8')}>{t('calendar.export')}</button>
        <p class="muted small">{t('calendar.exportHint')}</p>
      </div>
    {/if}
  {/if}
</section>
