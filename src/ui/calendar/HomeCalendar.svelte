<script lang="ts">
  // Home: the coming seven days, with what is on the one that is picked.
  import { onMount } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { loadEvents } from '../../core/eventsStore.svelte.ts';
  import { dayAfter } from '../../core/homework.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { loadTimetable } from '../../core/timetableStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { allPlans } from '../homework/plan.ts';
  import { dayInfo, dayLabel, isEmpty, longDay, shortWeekday } from './day.ts';
  import DayLines from './DayLines.svelte';
  import DayTimes from './DayTimes.svelte';
  import DayMarks from './DayMarks.svelte';
  import { t } from '../../i18n/i18n.ts';

  // Without storage the week is simply empty.
  onMount(() => {
    for (const load of [loadEvents, loadTasks, loadTimetable]) void load().catch(() => {});
  });
  const today = $derived(dayKey(new Date(clock.now)));
  const plans = $derived(allPlans(homework.tasks, today));
  const week = $derived(Array.from({ length: 7 }, (_, i) => dayInfo(dayAfter(today, i), today, plans)));
  let picked = $state('');
  const shown = $derived(week.find((d) => d.day === picked) ?? week[0]!);
</script>

<section class="cf-cal-home" aria-labelledby="home-calendar" data-testid="home-calendar">
  <header>
    <h2 id="home-calendar">{longDay(shown.day)}</h2>
    <a class="cf-link" href="#/calendar{shown.day === today ? '' : `/${shown.day}`}">{t('calendar.title')}</a>
  </header>
  <div class="cf-cal-strip" role="group" aria-label={t('calendar.week')}>
    {#each week as info (info.day)}
      <button type="button" class:test={info.tests.length + info.exams.length > 0} class:today={info.day === today} aria-pressed={info.day === shown.day} aria-label={dayLabel(info, today)} onclick={() => (picked = info.day)}>
        <span class="cf-cal-weekday">{shortWeekday(info.day)}</span>
        <span class="cf-cal-number">{Number(info.day.slice(8))}</span>
        <DayMarks {info} />
      </button>
    {/each}
  </div>
  <div aria-live="polite">
    {#if isEmpty(shown)}<p class="cf-muted">{t('calendar.nothing')}</p>{:else}<DayLines info={shown} untimed /><DayTimes info={shown} {today} />{/if}
  </div>
</section>
