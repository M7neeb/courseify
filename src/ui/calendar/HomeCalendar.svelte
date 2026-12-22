<script lang="ts">
  // Home: what matters now, the coming seven days, and the picked one as a line and a list.
  import { onMount } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { loadEvents } from '../../core/eventsStore.svelte.ts';
  import { dayAfter } from '../../core/homework.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { allPlans } from '../homework/plan.ts';
  import { dayInfo, dayLabel, isEmpty, longDay, shortWeekday } from './day.ts';
  import SessionStart from '../session/SessionStart.svelte';
  import DayLines from './DayLines.svelte';
  import DayTimes from './DayTimes.svelte';
  import DayMarks from './DayMarks.svelte';
  import { fetchedSubjects, holidayOn, school } from '../../core/schoolStore.svelte.ts';
  import { loadTimetable, timetable } from '../../core/timetableStore.svelte.ts';
  import Changes from '../school/Changes.svelte';
  import DayTrack from '../school/DayTrack.svelte';
  import SchoolNow from '../school/SchoolNow.svelte';
  import { blocksOf } from '../school/blocks.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  // Without storage the week is simply empty.
  onMount(() => {
    for (const load of [loadEvents, loadTasks, loadTimetable]) void load().catch(() => {});
  });
  let { picked = $bindable('') }: { picked?: string } = $props();
  const today = $derived(dayKey(new Date(clock.now)));
  const plans = $derived(allPlans(homework.tasks, today));
  const week = $derived(Array.from({ length: 7 }, (_, i) => dayInfo(dayAfter(today, i), today, plans)));
  const shown = $derived(week.find((d) => d.day === picked) ?? week[0]!);
  const hasSchool = $derived(fetchedSubjects().length + timetable.hours.length > 0);
  // A line with one short block on it says nothing.
  const drawn = $derived(shown.school.length > 0 || blocksOf(shown, today, clock.now).length > 2);
</script>

<section class="cf-cal-home" aria-labelledby="home-calendar" data-testid="home-calendar">
  {#if hasSchool}<SchoolNow /><Changes />{:else if school.loaded}<p class="cf-muted">{t('now.none')} <a href="#/school">{t('calendar.school')}</a></p>{/if}
  <div class="cf-cal-strip" role="group" aria-label={t('calendar.week')}>
    {#each week as info (info.day)}
      <button type="button" class:test={info.tests.length + info.exams.length > 0} class:today={info.day === today} aria-pressed={info.day === shown.day} aria-label={dayLabel(info, today)} onclick={() => (picked = info.day)}>
        <span class="cf-cal-weekday">{shortWeekday(info.day)}</span>
        <span class="cf-cal-number">{Number(info.day.slice(8))}</span>
        <span class="cf-strip-lessons" class:holiday={!!holidayOn(info.day) && info.school.length === 0} aria-hidden="true">{#each info.school.filter((l) => l.state !== 'cancelled').slice(0, 6) as l, i (i)}<span style={subjectColor(l.subject)}></span>{/each}</span>
        <DayMarks {info} />
      </button>
    {/each}
  </div>
  {#if shown.day === today}<SessionStart {today} />{/if}
  <div aria-live="polite">
    {#if isEmpty(shown)}<p class="cf-muted">{t('calendar.nothing')}</p>{:else}{#if drawn}<DayTrack info={shown} {today} />{/if}<DayLines info={shown} untimed /><DayTimes info={shown} {today} ticks={shown.day === today} />{/if}
  </div>
  <p class="cf-small"><a href="#/calendar{shown.day === today ? '' : `/${shown.day}`}">{t('calendar.title')}</a></p>
</section>
