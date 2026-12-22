<script lang="ts">
  // Home: homework due by tomorrow, late homework, and tests of the coming week.
  import { onMount } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { comingUp, dayAfter } from '../../core/homework.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { fetchedLessons } from '../../core/schoolStore.svelte.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { app } from '../../core/state.svelte.ts';
  import { schoolDay } from '../../core/timetable.ts';
  import { loadTimetable, timetable } from '../../core/timetableStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dayName } from './days.ts';
  import TaskLine from './TaskLine.svelte';
  import { t } from '../../i18n/i18n.ts';

  const SHOWN = 4;
  // Without storage there is nothing to announce.
  onMount(() => {
    void loadTasks().catch(() => {});
    void loadTimetable().catch(() => {});
  });
  const today = $derived(dayKey(new Date(clock.now)));
  const tasks = $derived(comingUp(homework.tasks, today));
  // The school app knows about holidays and cancelled lessons, so it goes first.
  const school = $derived.by(() => {
    const time = timeOf(new Date(clock.now));
    for (let i = 0; i < 14; i++) {
      const date = dayAfter(today, i);
      const lessons = fetchedLessons(date);
      if (!lessons) break;
      const on = lessons.filter((l) => l.state !== 'cancelled');
      if (on.length > 0 && (i > 0 || on.some((l) => l.end > time))) return { date, lessons: on };
    }
    return schoolDay(timetable.hours, new Date(clock.now), app.settings.schoolBack);
  });
</script>

{#if tasks.length > 0 || school}
  <section class="cf-coming" aria-labelledby="home-homework">
    <h2 id="home-homework">{t('homework.comingUp')}</h2>
    {#if school}<p class="cf-coming-school"><a href="#/timetable">{dayName(school.date, today)}, {school.lessons[0]!.start}</a> {[...new Set(school.lessons.map((l) => l.subject))].join(', ')}</p>{/if}
    {#if tasks.length > 0}
      <ul>
        {#each tasks.slice(0, SHOWN) as task (task.id)}<li><TaskLine {task} when={dayName(task.due, today)} /></li>{/each}
      </ul>
      <p class="cf-small"><a href="#/homework">{tasks.length > SHOWN ? t('homework.more', { n: tasks.length - SHOWN }) : t('homework.all')}</a></p>
    {/if}
  </section>
{/if}
