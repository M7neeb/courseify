<script lang="ts">
  // Home: what to do today for each test that has a plan.
  import { dayKey } from '../../core/activity.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { plannedTests, taskName, whenText } from './plan.ts';
  import NoteLines from '../subjects/NoteLines.svelte';
  import PlanSteps from './PlanSteps.svelte';
  import { t } from '../../i18n/i18n.ts';

  // Tests further off are on the Homework page.
  const SHOWN = 2;
  const today = $derived(dayKey(new Date(clock.now)));
  const tests = $derived(plannedTests(homework.tasks, today).slice(0, SHOWN));
</script>

{#each tests as { task, course, plan } (task.id)}
  {@const steps = plan.days[0]?.steps ?? []}
  <section class="cf-coming cf-study-today" aria-labelledby="study-{task.id}">
    <h2 id="study-{task.id}">{t('testplan.studyFor', { test: taskName(task) })}</h2>
    <p class="cf-muted cf-small">{whenText(task.due, today)}, {t('testplan.ready', { n: plan.ready })}</p>
    <NoteLines test={task.id} />
    {#if steps.length > 0}<PlanSteps {steps} courseId={course?.id} taskId={task.id} linked />{/if}
    {#if steps.length === 0}<p>{t('testplan.free')}</p>
    {:else if steps.every((s) => s.done)}<p>{t('testplan.allDone')}</p>{/if}
    <p class="cf-small"><a href="#/homework/plan/{encodeURIComponent(task.id)}">{t('testplan.open')}</a></p>
  </section>
{/each}
