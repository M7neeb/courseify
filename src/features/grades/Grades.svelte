<script lang="ts">
  // Grades: the learner's marks from school, how they went over time, and where each subject stands.
  import { onMount } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { app, showToast, updateSettings } from '../../core/state.svelte.ts';
  import { addMark, finalMark, overallAverages, overallTrend, subjectList, type NewMark } from '../../core/grades.ts';
  import { changeMarks, grades, loadMarks } from '../../core/gradesStore.svelte.ts';
  import { spanStart, SPANS } from '../../core/subjects.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import Awaiting from '../../ui/grades/Awaiting.svelte';
  import { number, withUnit } from '../../ui/grades/format.ts';
  import MarkChart from '../../ui/grades/MarkChart.svelte';
  import MarkForm from '../../ui/grades/MarkForm.svelte';
  import { shortSubject, subjectColor } from '../../ui/subjects/color.svelte.ts';
  import SubjectMarks from '../../ui/grades/SubjectMarks.svelte';
  import { t } from '../../i18n/i18n.ts';

  let blocked = $state(false);
  void loadMarks().catch(() => (blocked = true));

  const from = $derived(spanStart(app.settings.gradeSpan, dayKey(new Date(clock.now))));
  const marks = $derived(grades.marks.filter((m) => m.date >= from));
  const subjects = $derived(subjectList(marks, app.settings.written));
  const overall = $derived(overallAverages(subjects));
  const report = (scale: string) => {
    const own = subjects.filter((s) => s.scale === scale);
    return own.reduce((n, s) => n + finalMark(s.average), 0) / own.length;
  };
  // A finished test opens the form with its subject and day filled in.
  const start = grades.start;
  let adding = $state(start !== null);
  onMount(() => (grades.start = null));

  async function add(mark: NewMark) {
    // First, or the form closes with the first mark and forgets the subject.
    adding = true;
    await changeMarks((all) => addMark(all, mark));
    showToast(t('grades.added', { subject: mark.subject.trim() }));
  }
</script>

<section class="stack cf-grades">
  <div class="page-head">
    <div class="page-title-group">
      <h1>{t('grades.title')}</h1>
      <p class="muted page-intro">{t('grades.intro')}</p>
    </div>
  </div>

  {#if blocked}
    <p role="alert">{t('grades.blocked')}</p>
  {:else if grades.loaded}
    <Awaiting />
    {#if grades.marks.length > 0 && !adding}
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={() => (adding = true)}>{t('grades.new')}</button></div>
    {:else}
      <section aria-labelledby="grade-new">
        <h2 id="grade-new">{t('grades.new')}</h2>
        <MarkForm {start} onSave={add} onCancel={grades.marks.length > 0 ? () => (adding = false) : undefined} />
      </section>
    {/if}

    {#if grades.marks.length > 0}
      <div class="cf-segmented" role="group" aria-label={t('grades.span')}>
        {#each SPANS as s (s)}<button type="button" aria-pressed={app.settings.gradeSpan === s} onclick={() => void updateSettings({ gradeSpan: s })}>{t(`grades.span.${s}`)}</button>{/each}
      </div>
      {#if subjects.length === 0}<p class="cf-muted">{t('grades.spanEmpty')}</p>{/if}
    {/if}
    {#each overall as o (o.scale)}
      <section class="cf-grades-subject cf-grades-all" aria-label={t('grades.overall', { n: o.subjects })}>
        <header>
          <h2>{t('grades.overall', { n: o.subjects })}</h2>
          <p><strong>{withUnit(o.average, o.scale)}</strong></p>
        </header>
        <MarkChart points={overallTrend(marks, o.scale, app.settings.written)} scale={o.scale} name={t('grades.allSubjects')} />
        {#if o.scale !== 'percent'}<p class="cf-grades-final">{t('grades.report')} <strong>{number(report(o.scale))}</strong></p>{/if}
      </section>
    {/each}

    {#each subjects as s (s.scale + s.key)}
      <section class="cf-grades-subject" aria-label={s.subject} data-testid="grade-subject" style={subjectColor(s.subject)}>
        <header>
          <span class="cf-subject-code" aria-hidden="true">{shortSubject(s.subject)}</span>
          <h2><a href="#/subjects/{encodeURIComponent(s.key)}">{s.subject}</a></h2>
          <p><span class="cf-muted cf-small">{t('grades.average')}</span> <strong>{withUnit(s.average, s.scale)}</strong></p>
        </header>
        <SubjectMarks subject={s} />
      </section>
    {/each}
  {/if}
</section>
