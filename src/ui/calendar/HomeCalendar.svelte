<script lang="ts">
  // Home: what matters now, the coming seven days, and the picked one as a line and a list.
  import { onMount, type Snippet } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { loadEvents } from '../../core/eventsStore.svelte.ts';
  import { dayAfter } from '../../core/homework.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { allPlans } from '../homework/plan.ts';
  import { dayInfo, dayLabel, isEmpty, longDay, shortWeekday } from './day.ts';
  import SessionStart from '../session/SessionStart.svelte';
  import TimeToday from '../session/TimeToday.svelte';
  import { barsIn } from '../../core/calendarGrid.ts';
  import Bars from './Bars.svelte';
  import { spansOf } from './layers.ts';
  import DayLines from './DayLines.svelte';
  import DayTimes from './DayTimes.svelte';
  import DayChips from './DayChips.svelte';
  import { fetchedSubjects, holidayOn, school } from '../../core/schoolStore.svelte.ts';
  import { loadTimetable, timetable } from '../../core/timetableStore.svelte.ts';
  import Changes from '../school/Changes.svelte';
  import DayTrack from '../school/DayTrack.svelte';
  import LessonCard from '../school/LessonCard.svelte';
  import LessonLog from '../school/LessonLog.svelte';
  import SchoolNow from '../school/SchoolNow.svelte';
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { blocksOf } from '../school/blocks.ts';
  import { t } from '../../i18n/i18n.ts';

  // Without storage the week is simply empty.
  onMount(() => {
    for (const load of [loadEvents, loadTasks, loadTimetable]) void load().catch(() => {});
  });
  /** `children` comes between the week and the day. */
  let { picked = $bindable(''), children }: { picked?: string; children?: Snippet } = $props();
  const today = $derived(dayKey(new Date(clock.now)));
  const plans = $derived(allPlans(homework.tasks, today));
  const week = $derived(Array.from({ length: 7 }, (_, i) => dayInfo(dayAfter(today, i), today, plans)));
  const bars = $derived(barsIn(week.map((d) => d.day), spansOf(week, true), 2));
  const barred = $derived(new Set(bars.map((b) => b.id)));
  const shown = $derived(week.find((d) => d.day === picked) ?? week[0]!);
  let lesson = $state.raw<SchoolLesson | null>(null);
  const hasSchool = $derived(fetchedSubjects().length + timetable.hours.length > 0);
  // A line with one short block on it says nothing.
  const drawn = $derived(shown.school.length > 0 || blocksOf(shown, today, clock.now).length > 2);
</script>

<section class="cf-cal-home" aria-labelledby="home-calendar" data-testid="home-calendar">
  {#if hasSchool}<SchoolNow /><Changes days={4} />{:else if school.loaded}<p class="cf-muted">{t('now.none')} <a href="#/school">{t('calendar.school')}</a></p>{/if}
  <div class="cf-session-line"><SessionStart {today} /><TimeToday {today} minutes={week[0]!.minutes} /></div>
  {#if hasSchool}<LessonLog />{/if}
  <div class="cf-cal-strip" style="--lanes: {bars.reduce((n, b) => Math.max(n, b.lane + 1), 0)}" role="group" aria-label={t('calendar.week')}>
    {#each week as info (info.day)}
      <button type="button" class:test={info.tests.length + info.exams.length > 0} class:today={info.day === today} class:holiday={!!holidayOn(info.day)} aria-pressed={info.day === shown.day} aria-label={dayLabel(info, today)} onclick={() => { picked = info.day; lesson = null; }}>
        <span class="cf-cal-weekday">{shortWeekday(info.day)}</span>
        <span class="cf-cal-number">{Number(info.day.slice(8))}</span>
        <DayChips {info} max={2} changes {barred} />
      </button>
    {/each}
    <Bars {bars} columns={7} />
  </div>
  {@render children?.()}
  <div aria-live="polite">
    <h2 class="cf-home-day">{shown.day === today ? t('home.yourDay') : longDay(shown.day)}</h2>
    {#if isEmpty(shown)}<p class="cf-muted">{t('calendar.nothing')}</p>{:else}{#if drawn}<DayTrack info={shown} {today} />{/if}<DayLines info={shown} untimed />{#if lesson?.day === shown.day}{#key lesson}<LessonCard {lesson} onClose={() => (lesson = null)} />{/key}{/if}<DayTimes info={shown} {today} onLesson={(l) => (lesson = l)} ticks={shown.day === today} />{/if}
  </div>
  <p class="cf-small"><a href="#/calendar{shown.day === today ? '' : `/${shown.day}`}">{t('calendar.title')}</a></p>
</section>
