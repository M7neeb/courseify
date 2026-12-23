<script lang="ts">
  // The coming weeks as a list to scroll through. A tap on the date opens the whole day in its place.
  import type { Snippet } from 'svelte';
  import { fly } from 'svelte/transition';
  import { eventTime, duration, monthName, plannedName, schoolText, shortWeekday, longDay, type DayInfo } from '../../ui/calendar/day.ts';
  import { shows } from '../../ui/calendar/layers.ts';
  import { isHoliday } from '../../core/schoolStore.svelte.ts';
  import SchoolStrip from '../../ui/calendar/SchoolStrip.svelte';
  import { dateText } from '../../ui/homework/days.ts';
  import { taskName } from '../../ui/homework/plan.ts';
  import TaskLine from '../../ui/homework/TaskLine.svelte';
  import ChangeText from '../../ui/school/ChangeText.svelte';
  import { shortSubject, subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { motionMs } from '../../ui/motion.ts';
  import { t } from '../../i18n/i18n.ts';

  let { days, today, open, onDay, children }: { days: DayInfo[]; today: string; open: string; onDay: (day: string) => void; children: Snippet } = $props();

  /** Something that lasts longer stands on its first day only. */
  const eventsOf = (d: DayInfo) => d.events.filter((x) => shows(isHoliday(x.event) ? 'school' : 'events') && (x.first === d.day || d.day === days[0]?.day));
  const shown = $derived(days.flatMap((d) => {
    const events = eventsOf(d);
    const tests = shows('tests') ? d.tests : [];
    const exams = shows('tests') ? d.exams : [];
    const homework = shows('homework') ? d.homework : [];
    const school = shows('school') && (d.school.length > 0 || d.away.length > 0);
    const study = shows('study') && d.minutes > 0;
    const plain = tests.length + exams.length + homework.length + events.length === 0 && !d.change && !study;
    return school || !plain || d.day === today || d.day === open ? [{ d, events, tests, exams, homework, school, study, plain }] : [];
  }));
  const learnt = (d: DayInfo) => [...new Set(d.study.map((s) => s.planned.task?.subject || plannedName(s.planned)))];
</script>

<ol class="cf-days" data-testid="day-list">
  {#each shown as { d, events, tests, exams, homework, school, study, plain }, i (d.day)}
    {#if i > 0 && shown[i - 1]!.d.day.slice(0, 7) !== d.day.slice(0, 7)}<li class="cf-days-month"><h2>{monthName(d.day)}</h2></li>{/if}
    <li class:today={d.day === today} class:past={d.day < today} class:plain={plain && d.day !== open} class:open={d.day === open} data-testid="list-day">
      <button type="button" class="cf-days-date" data-day={d.day} aria-expanded={d.day === open} aria-label={longDay(d.day)} onclick={() => onDay(d.day === open ? '' : d.day)}>
        <span class="cf-cal-weekday">{shortWeekday(d.day)}</span><span class="cf-cal-number">{Number(d.day.slice(8))}</span>
      </button>
      {#if d.day === open}
        <div class="cf-days-open" in:fly={{ y: -6, duration: motionMs(180) }}>{@render children()}</div>
      {:else}
        <div class="cf-days-what">
          {#each tests as task (task.id)}<a class="cf-days-test" class:done={!!task.done} style={subjectColor(task.subject || task.text)} href="#/homework/plan/{encodeURIComponent(task.id)}"><strong>{t('homework.kind.test')}: {task.subject || task.text}</strong>{#if task.subject && task.text}<span>{task.text}</span>{/if}<span class="sr-only">{taskName(task)}</span></a>{/each}
          {#each exams as exam (exam.key)}<a class="cf-days-test" style={subjectColor(exam.course?.subject ?? '')} href="#/course/{encodeURIComponent(exam.course?.id ?? '')}"><strong>{t('calendar.exam')}: {plannedName(exam)}</strong></a>{/each}
          {#each events as x (x.event.id)}<p class="cf-days-event"><span class="cf-days-time">{eventTime(x, d.day) || (x.first === x.last ? t('calendar.allDay') : t('calendar.to', { time: dateText(x.last) }))}</span><strong>{x.event.title}</strong></p>{/each}
          {#each homework as task (task.id)}<TaskLine {task} />{/each}
          {#if school}
            <div class="cf-days-school">
              {#if d.school.length > 0}<p>{schoolText(d)}</p><SchoolStrip lessons={d.school} />{/if}
              {#if d.change}<p class="cf-days-change"><ChangeText change={d.change} /></p>{/if}
              {#if d.away.length > 0}<p class="cf-muted">{t('calendar.away')}</p>{/if}
            </div>
          {/if}
          {#if study}<p class="cf-days-study"><span>{t('calendar.study', { time: duration(d.minutes) })}<span class="sr-only">: {learnt(d).join(', ')}</span></span>{#each learnt(d) as s (s)}<span class="cf-daychip test" aria-hidden="true" style={subjectColor(s)} title={s}><span class="cf-daychip-short">{shortSubject(s)}</span></span>{/each}</p>{/if}
          {#if plain && !school}<p class="cf-muted">{t('calendar.nothing')}</p>{/if}
        </div>
      {/if}
    </li>
  {/each}
</ol>
{#if shown.length === 0}<p class="cf-muted">{t('calendar.nothing')}</p>{/if}
