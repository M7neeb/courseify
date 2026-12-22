<script lang="ts">
  // Home: late homework, and what is due by tomorrow without being on today's plan (calendar/DayTimes). Tests have their own place (school/TestsAhead).
  import { onMount } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { comingUp } from '../../core/homework.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dayName } from './days.ts';
  import { allPlans, homeworkOn } from './plan.ts';
  import TaskLine from './TaskLine.svelte';
  import { t } from '../../i18n/i18n.ts';

  const SHOWN = 4;
  // Without storage there is nothing to announce.
  onMount(() => {
    void loadTasks().catch(() => {});
  });
  const today = $derived(dayKey(new Date(clock.now)));
  const planned = $derived(homeworkOn(allPlans(homework.tasks, today), today));
  const tasks = $derived(comingUp(homework.tasks, today).filter((x) => x.kind === 'homework' && !planned.includes(x.id)));
</script>

{#if tasks.length > 0}
  <section class="cf-coming" aria-labelledby="home-homework">
    <h2 id="home-homework">{t('homework.comingUp')}</h2>
    <ul>
      {#each tasks.slice(0, SHOWN) as task (task.id)}<li><TaskLine {task} when={dayName(task.due, today)} /></li>{/each}
    </ul>
    <p class="cf-small"><a href="#/homework">{tasks.length > SHOWN ? t('homework.more', { n: tasks.length - SHOWN }) : t('homework.all')}</a></p>
  </section>
{/if}
