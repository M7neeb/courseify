<script lang="ts">
  // The focus timer: pick a length, study, take a break. The clock also shows in the header.
  import { app, navigate, showToast } from '../../core/state.svelte.ts';
  import { logStudy } from '../../core/homework.ts';
  import { changeTasks, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import type { StudyLog } from '../../core/types.ts';
  import HowWasIt from '../../ui/homework/HowWasIt.svelte';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dayKey, lastDays } from '../../core/activity.ts';
  import { BREAK_LENGTHS, clockText, focusBySubject, KEEP_MINUTES, WORK_LENGTHS, type FocusStep } from '../../core/focus.ts';
  import { focus, startFocus, stopFocus } from '../../core/focusStore.svelte.ts';
  import { subjectKey } from '../../core/subjects.ts';
  import { allSubjects, loadSubjects } from '../../ui/subjects/list.ts';
  import { t } from '../../i18n/i18n.ts';

  loadSubjects();
  const subjects = $derived(allSubjects());

  async function answer(step: FocusStep, went: StudyLog['went']) {
    await loadTasks();
    await changeTasks((all) => logStudy(all, step.task, step.topic, went));
    if (focus.ended) focus.ended = { kind: focus.ended.kind, kept: focus.ended.kept };
    showToast(t('topics.logged'), { actionLabel: t('testplan.open'), onAction: () => navigate({ name: 'homework', plan: step.task }) });
  }

  const today = $derived(dayKey(new Date(clock.now)));
  const days = $derived(lastDays(today, 7).map((d) => app.activity[d]));
  const week = $derived(days.reduce((n, d) => n + (d?.focus ?? 0), 0));
  const bySubject = $derived(focusBySubject(days));
  const picked = $derived(subjects.find((s) => s.key === subjectKey(focus.subject))?.name ?? focus.subject);
  const breaks = $derived(focus.ended?.kind === 'work' && focus.ended.kept > 0);
</script>

<section class="stack cf-focus">
  <div class="page-head">
    <div class="page-title-group">
      <h1>{t('focus.title')}</h1>
      <p class="muted page-intro">{t('focus.intro')}</p>
    </div>
  </div>

  {#if focus.run}
    <div class="cf-focus-now">
      <p class="muted">{focus.run.step ? [focus.run.subject, focus.run.step.title].filter(Boolean).join(': ') : focus.run.subject ? t('focus.workingFor', { subject: focus.run.subject }) : t(focus.run.kind === 'work' ? 'focus.working' : 'focus.resting')}</p>
      <p class="cf-focus-clock" role="timer" data-testid="focus-clock">{clockText(focus.left)}</p>
      <div class="cf-focus-line" aria-hidden="true"><span style:transform="scaleX({1 - focus.left / (focus.run.minutes * 60_000)})"></span></div>
      <button type="button" class="btn" onclick={stopFocus}>{t(focus.run.kind === 'work' ? 'focus.stop' : 'focus.endBreak')}</button>
    </div>
  {:else}
    {#if focus.ended}
      <p role="status" class="cf-focus-ended">
        {focus.ended.kind === 'break' ? t('focus.breakOver') : focus.ended.kept > 0 ? t('focus.kept', { n: focus.ended.kept }) : t('focus.tooShort', { n: KEEP_MINUTES })}
      </p>
    {/if}
    {#if focus.ended?.step}
      {@const step = focus.ended.step}
      <div class="cf-focus-step"><strong>{step.title}</strong><HowWasIt onpick={(went) => void answer(step, went)} /></div>
    {/if}
    {#if breaks}
      <div class="cf-focus-pick" role="group" aria-label={t('focus.takeBreak')}>
        <h2>{t('focus.takeBreak')}</h2>
        {#each BREAK_LENGTHS as n (n)}<button type="button" class="btn" onclick={() => startFocus(n, 'break')}>{t('focus.minutes', { n })}</button>{/each}
      </div>
    {/if}
    {#if subjects.length > 0 || picked}
      <label class="cf-field cf-focus-subject"><span>{t('focus.for')}</span>
        <select value={picked} onchange={(e) => (focus.subject = e.currentTarget.value)}>
          <option value="">{t('focus.noSubject')}</option>
          {#if picked && !subjects.some((s) => s.name === picked)}<option>{picked}</option>{/if}
          {#each subjects as s (s.key)}<option>{s.name}</option>{/each}
        </select>
      </label>
    {/if}
    <div class="cf-focus-pick" role="group" aria-label={t('focus.pick')}>
      <h2>{t('focus.pick')}</h2>
      {#each WORK_LENGTHS as n (n)}<button type="button" class="btn" class:primary={n === 25 && !breaks} onclick={() => startFocus(n)}>{t('focus.minutes', { n })}</button>{/each}
    </div>
  {/if}

  <dl class="cf-focus-sums">
    <div><dt>{t('focus.today')}</dt><dd data-testid="focus-today">{t('focus.minutes', { n: app.activity[today]?.focus ?? 0 })}</dd></div>
    <div><dt>{t('focus.week')}</dt><dd>{t('focus.minutes', { n: week })}</dd></div>
  </dl>
  {#if bySubject.length > 0}
    <section aria-labelledby="focus-subjects">
      <h2 id="focus-subjects" class="cf-focus-by">{t('focus.bySubject')}</h2>
      <ul class="cf-focus-subjects">
        {#each bySubject as s (s.key)}<li><a href="#/subjects/{encodeURIComponent(s.key)}">{subjects.find((x) => x.key === s.key)?.name ?? s.name}</a><span>{t('focus.minutes', { n: s.minutes })}</span></li>{/each}
      </ul>
    </section>
  {/if}
  <p class="muted small">{t('focus.note', { n: KEEP_MINUTES })}</p>
</section>
