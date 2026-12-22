<script lang="ts">
  // Grades: the learner's marks from school, with an average per subject.
  import { onMount } from 'svelte';
  import { app, showToast } from '../../core/state.svelte.ts';
  import { addMark, editMark, overallAverages, subjectList, type Mark, type MarkScale, type NewMark } from '../../core/grades.ts';
  import { bringBackMark, changeMarks, grades, loadMarks } from '../../core/gradesStore.svelte.ts';
  import MarkForm from './MarkForm.svelte';
  import NextMark from './NextMark.svelte';
  import { t } from '../../i18n/i18n.ts';

  let blocked = $state(false);
  void loadMarks().catch(() => (blocked = true));

  const subjects = $derived(subjectList(grades.marks));
  const overall = $derived(overallAverages(subjects));
  // A finished test on the Homework page opens the form with its subject and day filled in.
  const start = grades.start;
  let adding = $state(start !== null);
  onMount(() => (grades.start = null));
  let editing = $state('');

  const number = (n: number) => n.toLocaleString(app.settings.uiLanguage, { maximumFractionDigits: 2 });
  const withUnit = (n: number, scale: MarkScale) => (scale === 'marks' ? number(n) : t(`grades.value.${scale}`, { n: number(n) }));
  const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const label = (m: Mark) => `${m.name || day(m.date)}, ${withUnit(m.value, m.scale)}`;

  async function add(mark: NewMark) {
    // First, or the form closes with the first mark and forgets the subject.
    adding = true;
    await changeMarks((all) => addMark(all, mark));
    showToast(t('grades.added', { subject: mark.subject.trim() }));
  }
  async function save(id: string, mark: NewMark) {
    await changeMarks((all) => editMark(all, id, mark));
    editing = '';
  }
  async function remove(mark: Mark) {
    const copy = $state.snapshot(mark) as Mark;
    await changeMarks((all) => all.filter((m) => m.id !== copy.id));
    showToast(t('grades.deleted'), { actionLabel: t('common.undo'), onAction: () => void bringBackMark(copy) });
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
    {#each overall as o (o.scale)}
      <p class="cf-grades-overall">{t('grades.overall', { n: o.subjects })} <strong>{withUnit(o.average, o.scale)}</strong></p>
    {/each}

    {#if subjects.length > 0 && !adding}
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={() => (adding = true)}>{t('grades.new')}</button></div>
    {:else}
      <section aria-labelledby="grade-new">
        <h2 id="grade-new">{t('grades.new')}</h2>
        <MarkForm {start} onSave={add} onCancel={subjects.length > 0 ? () => (adding = false) : undefined} />
      </section>
    {/if}

    {#each subjects as s (s.scale + s.subject.toLocaleLowerCase())}
      <section class="cf-grades-subject" aria-label={s.subject} data-testid="grade-subject">
        <header>
          <h2>{s.subject}</h2>
          <p><span class="cf-muted cf-small">{t('grades.average')}</span> <strong>{withUnit(s.average, s.scale)}</strong></p>
        </header>
        <ul>
          {#each s.marks as m (m.id)}
            <li>
              {#if editing === m.id}
                <MarkForm mark={m} onSave={(mark) => save(m.id, mark)} onCancel={() => (editing = '')} />
              {:else}
                <span class="cf-grades-value">{number(m.value)}</span>
                <span class="cf-grades-what">
                  {#if m.name}<span>{m.name}</span>{/if}
                  <span class="cf-muted cf-small">{day(m.date)}{#if m.weight !== 1}, {t('grades.counts', { n: number(m.weight) })}{/if}</span>
                </span>
                <span class="cf-grades-do">
                  <button type="button" class="cf-link" aria-label={t('mycards.editLabel', { card: label(m) })} onclick={() => (editing = m.id)}>{t('mycards.edit')}</button>
                  <button type="button" class="cf-link" aria-label={t('mycards.deleteLabel', { card: label(m) })} onclick={() => remove(m)}>{t('mycards.delete')}</button>
                </span>
              {/if}
            </li>
          {/each}
        </ul>
        <NextMark subject={s} />
      </section>
    {/each}
  {/if}
</section>
