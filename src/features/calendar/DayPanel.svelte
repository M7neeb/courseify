<script lang="ts">
  // One day in full: tests, entries, school, homework and what to learn, with the forms to change them.
  import type { EventOn } from '../../core/events.ts';
  import type { Task } from '../../core/homework.ts';
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { app } from '../../core/state.svelte.ts';
  import { minutesFor } from '../../core/studyPlan.ts';
  import { dateText } from '../../ui/homework/days.ts';
  import { taskName, whenText } from '../../ui/homework/plan.ts';
  import PlanSteps from '../../ui/homework/PlanSteps.svelte';
  import TimeToday from '../../ui/session/TimeToday.svelte';
  import TaskLine from '../../ui/homework/TaskLine.svelte';
  import { duration, eventTime, isEmpty, longDay, plannedName, type DayInfo } from '../../ui/calendar/day.ts';
  import DayTimes from '../../ui/calendar/DayTimes.svelte';
  import { timedEvents } from '../../ui/calendar/times.ts';
  import { isFetched } from '../../core/schoolStore.svelte.ts';
  import { loadSubjectNotes, subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import ChangeText from '../../ui/school/ChangeText.svelte';
  import Lessons from '../../ui/school/Lessons.svelte';
  import NoteLines from '../../ui/subjects/NoteLines.svelte';
  import RowButton from '../../ui/RowButton.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { info, today, onEvent, onTask, onLesson }: { info: DayInfo; today: string; onEvent: (event: EventOn) => void; onTask: (task: Task) => void; onLesson: (lesson: SchoolLesson) => void } = $props();
  const now = $derived(info.day === today);
  /** What is due and has its place in today's plan is not listed twice. */
  const due = $derived(info.homework.filter((x) => !now || !info.toDo.includes(x.id)));
  const past = $derived(info.day < today ? app.activity[info.day] : undefined);
  // Past days have no plan, so what had a time is listed here.
  const loose = $derived(info.events.filter((x) => info.day < today || !timedEvents(info).includes(x)));
  void loadSubjectNotes().catch(() => {});
  /** Written that day, or about a test on it. */
  const notes = $derived(subjectNotes.notes.filter((n) => n.date === info.day || info.tests.some((x) => x.id === n.test)));
  const editLabel = (name: string) => t('mycards.editLabel', { card: name });
</script>

{#snippet row(time: string, text: string, note: string, edit?: () => void)}
  <div class="cf-cal-row">
    <span class="cf-cal-when">{time}</span>
    <span class="cf-task-text"><span>{text}</span>{#if note}<span class="cf-muted cf-small">{note}</span>{/if}</span>
    {#if edit}<span class="cf-grades-do"><RowButton icon="edit" label={editLabel(text)} onclick={edit} /></span>{/if}
  </div>
{/snippet}

{#if info.change}<p class="cf-days-change"><ChangeText change={info.change} /></p>{/if}
{#each info.away as a (a.id)}<p>{[t('calendar.away'), a.start && !a.end ? `${a.start}–${a.endTime}` : '', a.reason].filter(Boolean).join(', ')}. <strong>{t(a.excused ? 'absences.excused' : 'absences.notExcused')}</strong></p>{/each}
{#each info.tests as task (task.id)}
  <div class="cf-cal-test" data-testid="calendar-test">
    <TaskLine {task}>
      <span class="cf-grades-do">
        {#if !task.done && task.due >= today}<a class="cf-link" href="#/homework/plan/{encodeURIComponent(task.id)}" aria-label={t('testplan.openFor', { test: taskName(task) })}>{t('testplan.link')}</a>{/if}
        <RowButton icon="edit" label={editLabel(taskName(task))} onclick={() => onTask(task)} />
      </span>
    </TaskLine>
  </div>
{/each}
{#each info.exams as exam (exam.key)}
  <div class="cf-cal-test"><p><strong>{t('calendar.exam')}: <a href="#/course/{encodeURIComponent(exam.course?.id ?? '')}">{plannedName(exam)}</a></strong></p></div>
{/each}

{#if loose.length > 0}
  <ul>
    {#each loose as x (x.event.id)}
      <li data-testid="calendar-event">{@render row(eventTime(x, info.day) || t('calendar.allDay'), x.event.title, [x.first === x.last ? '' : `${dateText(x.first)} – ${dateText(x.last)}`, x.event.free && !isFetched(x.event) ? t('calendar.freeNote') : '', x.event.note ?? ''].filter(Boolean).join('. '), isFetched(x.event) ? undefined : () => onEvent(x))}</li>
    {/each}
  </ul>
{/if}
{#if info.day >= today}
  <DayTimes {info} {today} {onEvent} {onLesson} ticks={now} />
{:else if info.school.length > 0}
  <Lessons lessons={info.school} {onLesson} />
{/if}

{#if due.length > 0}
  <section class="cf-cal-part" aria-labelledby="cal-homework">
    <h3 id="cal-homework">{t('homework.title')}</h3>
    <ul>
      {#each due as task (task.id)}
        <li><TaskLine {task}><span class="cf-grades-do"><RowButton icon="edit" label={editLabel(taskName(task))} onclick={() => onTask(task)} /></span></TaskLine></li>
      {/each}
    </ul>
  </section>
{/if}

{#if now && info.full}<p class="cf-cal-full">{t('calendar.full', { time: duration(minutesFor(app.settings.studyTime, info.day, app.settings.studyToday)) })}</p>{/if}
{#if now}<TimeToday today={info.day} minutes={info.minutes} />{/if}
<!-- Today's steps are in the plan by the clock already. -->
{#if info.study.length > 0 && !now}
  <section class="cf-cal-part" aria-labelledby="cal-study" data-testid="calendar-study">
    <h3 id="cal-study">{t('calendar.toLearn')} <span>{t('calendar.about', { time: duration(info.minutes) })}</span></h3>
    {#if info.full}<p class="cf-cal-full">{t('calendar.full', { time: duration(minutesFor(app.settings.studyTime, info.day, app.settings.studyToday)) })}</p>{/if}
    {#each info.study as s (s.planned.key)}
      <div class="cf-cal-for">
        <p><strong>{plannedName(s.planned)}</strong> <span class="cf-muted">{whenText(s.planned.due, info.day)}, {duration(s.minutes)}</span></p>
        <PlanSteps steps={s.steps} courseId={s.planned.course?.id} taskId={s.planned.task?.id} />
      </div>
    {/each}
  </section>
{/if}

<NoteLines {notes} title />

{#if past && past.lessons + past.correct > 0}<p class="cf-muted">{t('calendar.past', { lessons: past.lessons, correct: past.correct })}</p>
{:else if isEmpty(info)}<p class="cf-muted">{t('calendar.nothing')}</p>{/if}
<span class="sr-only">{longDay(info.day)}</span>
