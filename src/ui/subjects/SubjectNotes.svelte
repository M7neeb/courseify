<script lang="ts">
  // Notes from school with a line to write a new one. A note that speaks of a test finds it by itself.
  import { dayKey } from '../../core/activity.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { addNote, byDate, editNote, testFor, type SubjectNote } from '../../core/subjectNotes.ts';
  import { bringBackNote, changeSubjectNotes, loadSubjectNotes, subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { subjectKey } from '../../core/subjects.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText } from '../homework/days.ts';
  import { taskName } from '../homework/plan.ts';
  import { allSubjects, loadSubjects } from './list.ts';
  import { t } from '../../i18n/i18n.ts';

  /** Only one subject, or all of them with the subject written next to each. */
  let { subject, name = '' }: { subject?: string; name?: string } = $props();
  const uid = $props.id();
  loadSubjects();
  void loadSubjectNotes().catch(() => {});

  const today = $derived(dayKey(new Date(clock.now)));
  const notes = $derived(byDate(subjectNotes.notes.filter((n) => subject === undefined || subjectKey(n.subject) === subject)));
  const testOf = (n: SubjectNote) => homework.tasks.find((x) => x.id === n.test);

  let text = $state('');
  let typed = $state('');
  let editing = $state('');
  const about = $derived(subject === undefined ? typed : name);
  const found = $derived(text.trim() ? testFor({ subject: about, text }, homework.tasks, today) : null);
  let link = $state(true);
  const ready = $derived(text.trim() !== '' && about.trim() !== '');

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!ready) return;
    const old = subjectNotes.notes.find((n) => n.id === editing);
    // A test the words no longer lead to stays only when the note was about it before.
    const test = link ? (found?.id ?? old?.test) : undefined;
    const note = { subject: about, text, date: old?.date ?? today, ...(test ? { test } : {}) };
    await changeSubjectNotes((all) => (old ? editNote(all, old.id, note) : addNote(all, note)));
    text = '';
    editing = '';
    link = true;
  }
  function edit(n: SubjectNote) {
    editing = n.id;
    text = n.text;
    typed = n.subject;
    link = true;
    document.getElementById(`${uid}-text`)?.focus();
  }
  async function remove(n: SubjectNote) {
    const copy = $state.snapshot(n) as SubjectNote;
    if (editing === copy.id) editing = text = '';
    await changeSubjectNotes((all) => all.filter((x) => x.id !== copy.id));
    showToast(t('snotes.deleted'), { actionLabel: t('common.undo'), onAction: () => void bringBackNote(copy) });
  }
</script>

<section class="cf-homework-day cf-snotes" aria-labelledby="{uid}-title">
  <h2 id="{uid}-title">{t('snotes.title')}</h2>
  <form onsubmit={save}>
    {#if subject === undefined}
      <label class="cf-field"><span>{t('grades.subject')}</span><input type="text" maxlength="60" list="{uid}-subjects" autocomplete="off" bind:value={typed} /></label>
      <datalist id="{uid}-subjects">{#each allSubjects() as s (s.key)}<option value={s.name}></option>{/each}</datalist>
    {/if}
    <label class="cf-field"><span>{t('snotes.text')}</span><textarea id="{uid}-text" rows="2" maxlength="1000" placeholder={t('snotes.example')} bind:value={text}></textarea></label>
    {#if found}<label class="check"><input type="checkbox" bind:checked={link} />{t('snotes.about', { test: taskName(found), day: dateText(found.due) })}</label>{/if}
    <div class="cf-actions">
      <button type="submit" class="cf-btn cf-btn-primary" disabled={!ready}>{t(editing ? 'common.save' : 'snotes.add')}</button>
      {#if editing}<button type="button" class="cf-btn cf-btn-ghost" onclick={() => { editing = ''; text = ''; }}>{t('common.cancel')}</button>{/if}
    </div>
  </form>
  {#if notes.length > 0}
    <ul>
      {#each notes as n (n.id)}
        {@const test = testOf(n)}
        <li data-testid="subject-note">
          <p>{n.text}</p>
          <p class="cf-muted cf-small">
            {#if subject === undefined}<a href="#/subjects/{encodeURIComponent(subjectKey(n.subject))}">{n.subject}</a>, {/if}{dateText(n.date)}{#if test}. <a href={test.study ? `#/homework/plan/${encodeURIComponent(test.id)}` : `#/calendar/${test.due}`}>{t('snotes.for', { test: taskName(test), day: dateText(test.due) })}</a>{/if}
          </p>
          <span class="cf-grades-do">
            <button type="button" class="cf-link" aria-label={t('mycards.editLabel', { card: n.text.slice(0, 60) })} onclick={() => edit(n)}>{t('mycards.edit')}</button>
            <button type="button" class="cf-link" aria-label={t('mycards.deleteLabel', { card: n.text.slice(0, 60) })} onclick={() => remove(n)}>{t('mycards.delete')}</button>
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</section>
