<script lang="ts">
  // The way to one test, day by day.
  import { dayKey } from '../../core/activity.ts';
  import { loadEvents } from '../../core/eventsStore.svelte.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { app, displayTitle, getCourse, updateCourseSettings } from '../../core/state.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText, dayName } from '../../ui/homework/days.ts';
  import { isBlocked, planOf, taskName, whenText } from '../../ui/homework/plan.ts';
  import PickCourse from './PickCourse.svelte';
  import PlanSteps from '../../ui/homework/PlanSteps.svelte';
  import NoteLines from '../../ui/subjects/NoteLines.svelte';
  import { enterMark } from '../../ui/homework/tick.ts';
  import { t } from '../../i18n/i18n.ts';

  let { id }: { id: string } = $props();

  let blocked = $state(false);
  // The days off come from the calendar.
  void loadTasks().catch(() => (blocked = true));
  void loadEvents().catch(() => {});

  const today = $derived(dayKey(new Date(clock.now)));
  const task = $derived(homework.tasks.find((x) => x.id === id && x.kind === 'test'));
  const over = $derived(!!task && (task.due < today || !!task.done));
  const found = $derived(task && !over ? planOf(task, today) : null);
  const course = $derived(task?.study ? getCourse(task.study.courseId) : undefined);
  const units = $derived(course && task?.study ? course.modules.filter((m) => task.study?.moduleIds.includes(m.id)) : []);
  const now = $derived(found?.plan.days[0]?.steps ?? []);
  const later = $derived(found?.plan.days.slice(1) ?? []);
  const trials = $derived([...(task?.study?.trials ?? [])].reverse());
  const locked = $derived(!!found && isBlocked(now, found.course));
</script>

<section class="stack cf-homework cf-testplan">
  <p class="cf-testplan-back"><a href="#/homework">{t('homework.all')}</a></p>
  {#if blocked}
    <p role="alert">{t('homework.blocked')}</p>
  {:else if homework.loaded && !task}
    <h1>{t('testplan.gone')}</h1>
    <p>{t('testplan.goneText')}</p>
  {:else if task}
    <div class="page-head">
      <div class="page-title-group">
        <h1>{taskName(task)}</h1>
        <p class="muted page-intro">{over ? dateText(task.due) : `${whenText(task.due, today)}, ${dateText(task.due)}`}</p>
      </div>
    </div>

    <NoteLines test={task.id} title />

    {#if over}
      <p>{t('testplan.over')}</p>
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={() => enterMark(task)}>{t('homework.enterMark')}</button></div>
    {:else if !task.study}
      <PickCourse {task} />
    {:else if !found}
      <p>{course ? t('testplan.unitsGone') : t('testplan.courseGone')}</p>
    {:else}
      {@const { plan } = found}
      <div class="cf-testplan-ready">
        <p><strong>{t('testplan.ready', { n: plan.ready })}</strong> <span class="cf-muted">{t('testplan.lessons', { n: plan.lessonsDone, total: plan.lessonsTotal })}</span></p>
        <span class="cf-progress cf-progress-wide" role="progressbar" aria-valuenow={plan.ready} aria-valuemin="0" aria-valuemax="100" aria-label={t('plan.readiness')}><span style:width={plan.ready + '%'}></span></span>
        <p class="cf-muted cf-small">{displayTitle(found.course)}: {units.map((u) => u.title).join(', ')}</p>
      </div>

      {#if locked}
        <div class="cf-testplan-locked">
          <p>{t('testplan.locked')}</p>
          <button type="button" class="cf-btn cf-btn-secondary" onclick={() => void updateCourseSettings(found.course.id, { gatingMode: 'free' })}>{t('testplan.unlock')}</button>
        </div>
      {/if}

      <section class="cf-homework-day" aria-labelledby="plan-today">
        <h2 id="plan-today">{t('homework.today')}</h2>
        {#if now.length > 0}<PlanSteps steps={now} courseId={found.course.id} taskId={task.id} linked />{/if}
        {#if plan.daysLeft === 0}<p>{t('testplan.goodLuck')}</p>
        {:else if now.length === 0}<p>{t('testplan.free')}</p>
        {:else if now.every((s) => s.done)}<p>{t('testplan.allDone')}</p>{/if}
      </section>
      {#each later as day (day.day)}
        <section class="cf-homework-day" aria-labelledby="plan-{day.day}">
          <h2 id="plan-{day.day}">{dayName(day.day, today)}</h2>
          <PlanSteps steps={day.steps} courseId={found.course.id} taskId={task.id} />
        </section>
      {/each}
      {#if later.length > 0}<p class="cf-muted cf-small cf-testplan-note">{t('testplan.moves')}{#if found.plan.shared > 0}{' '}{t('testplan.shared', { n: found.plan.shared })}{/if}{#if app.settings.restDays.length > 0}{' '}{t('testplan.rest')}{/if}</p>{/if}
    {/if}

    {#if trials.length > 0}
      <section class="cf-homework-day" aria-labelledby="plan-trials">
        <h2 id="plan-trials">{t('testplan.trials')}</h2>
        <ul class="cf-trials">
          {#each trials as trial (trial.at)}
            <li data-testid="trial"><span>{dateText(dayKey(new Date(trial.at)))}</span><span>{t('testplan.score', { right: trial.right, total: trial.total })}</span><strong>{Math.round((trial.right / trial.total) * 100)}%</strong></li>
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
</section>
