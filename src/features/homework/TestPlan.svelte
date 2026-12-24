<script lang="ts">
  // The way to one test, day by day.
  import { dayKey } from '../../core/activity.ts';
  import { loadEvents } from '../../core/eventsStore.svelte.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { activeCourses, app, displayTitle, getCourse, updateCourseSettings } from '../../core/state.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText, dayName } from '../../ui/homework/days.ts';
  import { isBlocked, planOf, taskName, whenText } from '../../ui/homework/plan.ts';
  import { dropStudy, rateUnit, setTopics } from '../../core/homework.ts';
  import { changeTasks } from '../../core/homeworkStore.svelte.ts';
  import { loadMarks } from '../../core/gradesStore.svelte.ts';
  import { coursesFor } from '../../core/courseMatch.ts';
  import { dayMinutes, minutesFor } from '../../core/studyPlan.ts';
  import { duration } from '../../ui/calendar/day.ts';
  import Rate from '../../ui/homework/Rate.svelte';
  import PickCourse from './PickCourse.svelte';
  import Topics from './Topics.svelte';
  import { loadSheets } from '../../core/sheetsStore.svelte.ts';
  import { loadPages, notePages } from '../../core/pagesStore.svelte.ts';
  import PageList from '../../ui/notebook/PageList.svelte';
  import { startSummary } from '../../ui/notebook/start.ts';
  import FormulasFor from '../../ui/FormulasFor.svelte';
  import ScopeCard from '../../ui/homework/ScopeCard.svelte';
  import TestMaterial from '../../ui/homework/TestMaterial.svelte';
  import TestWords from '../../ui/homework/TestWords.svelte';
  import PlanSteps from '../../ui/homework/PlanSteps.svelte';
  import NoteLines from '../../ui/subjects/NoteLines.svelte';
  import { enterMark } from '../../ui/homework/tick.ts';
  import { t } from '../../i18n/i18n.ts';

  let { id }: { id: string } = $props();

  let blocked = $state(false);
  // The days off come from the calendar.
  void loadTasks().catch(() => (blocked = true));
  void loadEvents().catch(() => {});
  void loadPages().catch(() => {});
  void loadSheets().catch(() => {});
  // How hard a subject is, is guessed from its marks.
  void loadMarks().catch(() => {});

  const today = $derived(dayKey(new Date(clock.now)));
  const task = $derived(homework.tasks.find((x) => x.id === id && x.kind === 'test'));
  const over = $derived(!!task && (task.due < today || !!task.done));
  const found = $derived(task && !over ? planOf(task, today) : null);
  const course = $derived(task?.study ? getCourse(task.study.courseId) : undefined);
  const units = $derived(course && task?.study ? course.modules.filter((m) => task.study?.moduleIds.includes(m.id)) : []);
  const pages = $derived(notePages.pages.filter((p) => p.test === id));
  const now = $derived(found?.plan.days[0]?.steps ?? []);
  const later = $derived(found?.plan.days.slice(1) ?? []);
  const left = $derived(found?.plan.days.reduce((n, d) => n + dayMinutes({ steps: d.steps.filter((s) => !s.done) }), 0) ?? 0);
  const tight = $derived(found?.plan.days.some((d) => dayMinutes(d) > Math.max(15, minutesFor(app.settings.studyTime, d.day, app.settings.studyToday) * 1.25)) ?? false);
  // A course that fits teaches more than a list of topics, so it is offered until topics were chosen.
  const fits = $derived(!!task && !task.study && !task.topics && coursesFor(task, activeCourses().filter((c) => c.modules.length > 0)).length > 0);
  const trials = $derived([...(task?.study?.trials ?? []), ...(task?.papers ?? [])].sort((a, b) => b.at.localeCompare(a.at)));
  const locked = $derived(!!found?.course && isBlocked(now, found.course));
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
    {:else if !found && !task.study}
      <p>{t('topics.off')}</p>
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={() => void changeTasks((all) => setTopics(all, task.id, undefined))}>{t('topics.on')}</button></div>
      <PickCourse {task} />
    {:else if !found}
      <p>{course ? t('testplan.unitsGone') : t('testplan.courseGone')}</p>
    {:else}
      {@const { plan } = found}
      <div class="cf-testplan-ready">
        <p><strong>{t('testplan.ready', { n: plan.ready })}</strong> <span class="cf-muted">{t(found.course ? 'testplan.lessons' : 'topics.count', { n: plan.lessonsDone, total: plan.lessonsTotal })}</span></p>
        <span class="cf-progress cf-progress-wide" role="progressbar" aria-valuenow={plan.ready} aria-valuemin="0" aria-valuemax="100" aria-label={t('plan.readiness')}><span style:width={plan.ready + '%'}></span></span>
        {#if found.course}<p class="cf-muted cf-small">{displayTitle(found.course)}: {units.map((u) => u.title).join(', ')}</p>{/if}
        {#if left > 0}<p>{t('topics.left', { time: duration(left) })}{#if tight}{' '}{t('topics.tight')} <a href="#/calendar">{t('topics.tightLink')}</a>{/if}</p>{/if}
      </div>

      {#if locked}
        <div class="cf-testplan-locked">
          <p>{t('testplan.locked')}</p>
          <button type="button" class="cf-btn cf-btn-secondary" onclick={() => found.course && void updateCourseSettings(found.course.id, { gatingMode: 'free' })}>{t('testplan.unlock')}</button>
        </div>
      {/if}

      {#if !found.course}<div class="cf-actions"><a class="cf-btn cf-btn-secondary" href="#/homework/test/{encodeURIComponent(task.id)}">{t('paper.take')}</a></div>{/if}

      {#if !found.course && !task.topics}<ScopeCard {task} />{/if}

      <TestWords {task} />

      <section class="cf-homework-day" aria-labelledby="plan-today">
        <h2 id="plan-today">{t('homework.today')}</h2>
        {#if now.length > 0}<PlanSteps steps={now} courseId={found.course?.id} taskId={task.id} linked />{/if}
        {#if plan.daysLeft === 0}<p>{t('testplan.goodLuck')}</p>
        {:else if now.length === 0}<p>{t('testplan.free')}</p>
        {:else if now.every((s) => s.done)}<p>{t('testplan.allDone')}</p>{/if}
      </section>
      <TestMaterial {task} />
      {#if found.course}
        <details class="cf-rate-units">
          <summary>{t('topics.rateUnits')}</summary>
          <ul class="cf-topics">
            {#each units as u (u.id)}
              {@const r = task.study?.rate?.[u.id] ?? { hard: 2, known: 0 }}
              <li><strong>{u.title}</strong><Rate name={u.title} hard={r.hard} known={r.known} onchange={(next) => void changeTasks((all) => rateUnit(all, task.id, u.id, next))} /></li>
            {/each}
          </ul>
          <button type="button" class="cf-link" onclick={() => void changeTasks((all) => dropStudy(all, task.id))}>{t('topics.withoutCourse')}</button>
        </details>
      {:else}
        <Topics {task} />
      {/if}
      {#each later as day (day.day)}
        <section class="cf-homework-day" aria-labelledby="plan-{day.day}">
          <h2 id="plan-{day.day}">{dayName(day.day, today)}</h2>
          <PlanSteps steps={day.steps} courseId={found.course?.id} taskId={task.id} compact />
        </section>
      {/each}
      {#if later.length > 0}<p class="cf-muted cf-small cf-testplan-note">{t('testplan.moves')}{#if found.plan.shared > 0}{' '}{t('testplan.shared', { n: found.plan.shared })}{/if}{#if app.settings.restDays.length > 0}{' '}{t('testplan.rest')}{/if}</p>{/if}
    {/if}

    <section class="cf-homework-day" aria-labelledby="plan-pages">
      <h2 id="plan-pages">{t('pages.ofTest')}</h2>
      {#if pages.length > 0}<PageList {pages} />
      {:else}<p>{t('pages.ofTestNone')}</p>{/if}
      {#if !over && pages.length === 0}<div class="cf-actions"><button type="button" class="cf-btn cf-btn-secondary" onclick={() => void startSummary(task)}>{t('pages.summary')}</button></div>{/if}
    </section>
    {#if !over}<FormulasFor subject={task.subject} topics={[task.text, ...(task.topics ?? []).map((x) => x.name), ...units.map((u) => u.title)]} />{/if}
    {#if !over && found && !task.study}
      <details class="cf-rate-units" open={fits}><summary>{t('topics.withCourse')}</summary><PickCourse {task} /></details>
    {/if}

    {#if trials.length > 0}
      <section class="cf-homework-day" aria-labelledby="plan-trials">
        <h2 id="plan-trials">{t('testplan.trials')}</h2>
        <ul class="cf-trials">
          {#each trials as trial (trial.at)}
            <li data-testid="trial"><span>{dateText(dayKey(new Date(trial.at)))}</span><span>{t('testplan.score', { right: trial.right.toLocaleString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB'), total: trial.total })}</span><strong>{Math.round((trial.right / trial.total) * 100)}%</strong></li>
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
</section>
