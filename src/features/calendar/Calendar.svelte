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
  import { dayInfo, dayLabel, duration, lines, longDay, monthName, plannedName, shortDate, shortWeekday, type DayInfo } from '../../ui/calendar/day.ts';
  import { timedDay } from '../../ui/calendar/times.ts';
  import { holidayOn } from '../../core/schoolStore.svelte.ts';
  import WeekGrid from '../../ui/school/WeekGrid.svelte';
  import { subjectColor } from '../../ui/subjects/color.svelte.ts';
  import DayMarks from '../../ui/calendar/DayMarks.svelte';
  import { dayName } from '../../ui/homework/days.ts';
  import { allPlans, taskName, whenText, type Planned } from '../../ui/homework/plan.ts';
  import TaskForm from '../../ui/homework/TaskForm.svelte';
  import DayPanel from './DayPanel.svelte';
  import EventForm from './EventForm.svelte';
  import StudyTime from './StudyTime.svelte';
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
  const first = $derived(weekStart(view === 'week' ? page : `${month}-01`));
  const grid = $derived.by(() => {
    const weeks = view === 'week' ? 1 : [4, 5, 6].find((n) => dayAfter(first, n * 7).slice(0, 7) > month)!;
    return Array.from({ length: weeks * 7 }, (_, i) => info(dayAfter(first, i)));
  });
  const shown = $derived(info(picked));

  function pick(day: string) {
    picked = day;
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
  let gridBox = $state<HTMLElement>();
  async function keys(event: KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!by) return;
    event.preventDefault();
    pick(dayAfter(picked, by));
    await tick();
    gridBox?.querySelector<HTMLElement>(`[data-day='${picked}']`)?.focus();
  }
  const tabDay = $derived(grid.some((d) => d.day === picked) ? picked : grid.find((d) => d.day.startsWith(month))!.day);

  // ---------- changing things ----------

  type Form = { kind: 'event'; on?: EventOn } | { kind: 'task'; task?: Task };
  let form = $state.raw<Form | null>(null);
  let panel = $state<HTMLElement>();
  async function open(next: Form) {
    form = next;
    await tick();
    panel?.querySelector('form')?.scrollIntoView({ block: 'nearest' });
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
  /** Holidays are named on their first day and on Mondays, not on every one. */
  const chips = (d: DayInfo) => {
    const holiday = holidayOn(d.day);
    const named = !holiday || holiday.day === d.day || new Date(`${d.day}T12:00:00`).getDay() === 1;
    return lines(d).filter((l) => l.kind !== 'school' && l.kind !== 'study' && (named || !l.key.endsWith(holiday!.id)));
  };
</script>

<section class="stack cf-homework cf-calendar">
  <div class="page-head">
    <div class="page-title-group">
      <h1>{t('calendar.title')}</h1>
      <p class="muted page-intro">{t('calendar.intro')}</p>
    </div>
  </div>

  {#if blocked}
    <p role="alert">{t('calendar.blocked')}</p>
  {:else if loaded}
    <div class="cf-cal-sheet">
      <header class="cf-cal-bar">
        <h2 aria-live="polite">{view === 'week' ? `${shortDate(first)} – ${shortDate(dayAfter(first, 6))}` : monthName(`${month}-15`)}</h2>
        <div class="cf-cal-turn">
          <button type="button" class="cf-btn cf-btn-ghost" onclick={() => turn(-1)} aria-label={t(view === 'week' ? 'calendar.prevWeek' : 'calendar.prevMonth')}><span aria-hidden="true">‹</span></button>
          <button type="button" class="cf-btn cf-btn-ghost" onclick={() => pick(today)}>{t('homework.today')}</button>
          <button type="button" class="cf-btn cf-btn-ghost" onclick={() => turn(1)} aria-label={t(view === 'week' ? 'calendar.nextWeek' : 'calendar.nextMonth')}><span aria-hidden="true">›</span></button>
        </div>
        <div class="cf-cal-views" role="group" aria-label={t('calendar.view')}>
          {#each ['month', 'week'] as const as v (v)}
            <button type="button" aria-pressed={view === v} onclick={() => { page = picked; void updateSettings({ calendarView: v }); }}>{t(`calendar.view.${v}`)}</button>
          {/each}
        </div>
      </header>

      {#if view === 'month'}
        <div class="cf-cal-head" aria-hidden="true">{#each grid.slice(0, 7) as d (d.day)}<span>{shortWeekday(d.day)}</span>{/each}</div>
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <div class="cf-cal-grid" bind:this={gridBox} onkeydown={keys} role="group" aria-label={monthName(`${month}-15`)}>
          {#each grid as d (d.day)}
            {@const list = chips(d)}
            <button
              type="button"
              data-day={d.day}
              class:outside={!d.day.startsWith(month)}
              class:past={d.day < today}
              class:today={d.day === today}
              class:test={d.tests.length + d.exams.length > 0}
              class:free={d.free}
              class:holiday={!!holidayOn(d.day)}
              aria-pressed={d.day === picked}
              aria-current={d.day === today ? 'date' : undefined}
              aria-label={dayLabel(d, today)}
              tabindex={d.day === tabDay ? 0 : -1}
              onclick={() => pick(d.day)}
            >
              <span class="cf-cal-top"><span class="cf-cal-number">{Number(d.day.slice(8))}</span><span class="cf-strip-lessons">{#each d.school.filter((l) => l.state !== 'cancelled').slice(0, 6) as l, i (i)}<span style={subjectColor(l.subject)}></span>{/each}</span></span>
              <span class="cf-cal-chips">
                {#each list.slice(0, list.length > 3 ? 2 : 3) as line (line.kind + line.key)}<span class={line.kind} class:done={line.done}>{line.text}</span>{/each}
                {#if list.length > 3}<span>{t('homework.more', { n: list.length - 2 })}</span>{/if}
              </span>
              {#if d.minutes > 0}<span class="cf-cal-minutes">{duration(d.minutes)}</span>{/if}
              <DayMarks info={d} />
            </button>
          {/each}
        </div>
        <p class="cf-cal-legend">
          <span><span class="cf-cal-mark test" aria-hidden="true"></span>{t('homework.kind.test')}</span>
          <span><span class="cf-cal-mark event" aria-hidden="true"></span>{t('calendar.entry')}</span>
          <span><span class="cf-cal-mark homework" aria-hidden="true"></span>{t('homework.kind.homework')}</span>
          <span><span class="cf-cal-load" aria-hidden="true"><span style:width="100%"></span></span>{t('calendar.learning')}</span>
        </p>
      {:else}
        <WeekGrid days={grid} {today} {picked} onDay={pick} />
      {/if}
    </div>

    <div class="cf-cal-below">
      <section class="cf-cal-day" aria-labelledby="calendar-day" bind:this={panel} data-testid="calendar-day">
        <h2 id="calendar-day">{longDay(picked)}</h2>
        {#if form?.kind === 'event'}
          {@const on = form.on}
          <EventForm event={on?.event} day={picked} onSave={saveEvent} onCancel={() => (form = null)} onDelete={on ? () => removeEvent(on.event) : undefined} onSkip={on?.event.repeat ? () => removeOne(on) : undefined} />
        {:else if form?.kind === 'task'}
          {@const task = form.task}
          <TaskForm {task} day={picked} onSave={saveTask} onCancel={() => (form = null)} onDelete={task ? () => removeTask(task) : undefined} />
        {:else}
          <DayPanel info={shown} {today} onEvent={(on) => open({ kind: 'event', on })} onTask={(task) => open({ kind: 'task', task })} />
          <div class="cf-actions">
            <button type="button" class="cf-btn cf-btn-primary" onclick={() => open({ kind: 'event' })}>{t('calendar.addEvent')}</button>
            <button type="button" class="cf-btn cf-btn-secondary" onclick={() => open({ kind: 'task' })}>{t('calendar.addTask')}</button>
          </div>
        {/if}
      </section>

      <div>
        <section class="cf-cal-tests" aria-labelledby="calendar-tests">
          <h2 id="calendar-tests">{t('calendar.tests')}</h2>
          {#if plans.length + loose.length === 0}<p class="cf-muted">{t('calendar.noTests')}</p>{/if}
          <ul>
            {#each plans as p (p.key)}
              <li>
                <span class="cf-task-text">
                  <span><strong>{plannedName(p)}</strong></span>
                  <span class="cf-muted cf-small">{[whenText(p.due, today), t('testplan.ready', { n: p.plan.ready }), pace(p)].filter(Boolean).join(', ')}</span>
                </span>
                <a class="cf-link" href={p.task ? `#/homework/plan/${encodeURIComponent(p.task.id)}` : `#/course/${encodeURIComponent(p.course?.id ?? '')}`} aria-label={t('testplan.openFor', { test: plannedName(p) })}>{t(p.task ? 'testplan.link' : 'calendar.course')}</a>
              </li>
            {/each}
            {#each loose as task (task.id)}
              <li>
                <span class="cf-task-text"><span><strong>{taskName(task)}</strong></span><span class="cf-muted cf-small">{whenText(task.due, today)}. {t('topics.off')}</span></span>
                <a class="cf-link" href="#/homework/plan/{encodeURIComponent(task.id)}" aria-label={t('testplan.openFor', { test: taskName(task) })}>{t('testplan.link')}</a>
              </li>
            {/each}
          </ul>
        </section>
        <StudyTime />
      </div>
    </div>
    <p class="cf-calendar-school"><a class="cf-link" href="#/school">{t('calendar.school')}</a></p>
    {#if file}
      <div class="cf-homework-calendar">
        <button type="button" class="cf-link" onclick={() => file && downloadFile('courseify-calendar.ics', file, 'text/calendar;charset=utf-8')}>{t('calendar.export')}</button>
        <p class="muted small">{t('calendar.exportHint')}</p>
      </div>
    {/if}
  {/if}
</section>
