<script lang="ts">
  // Notes from school with a line to write a new one. A note that speaks of a test finds it by itself.
  import { dayKey } from '../../core/activity.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { addNote, byDate, editNote, testFor, type SubjectNote } from '../../core/subjectNotes.ts';
  import { bringBackNote, changeSubjectNotes, loadSubjectNotes, subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { subjectKey } from '../../core/subjects.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { schoolOn } from '../calendar/day.ts';
  import { dateText } from '../homework/days.ts';
  import { taskName } from '../homework/plan.ts';
  import { shortSubject, subjectColor } from './color.svelte.ts';
  import { allSubjects, loadSubjects } from './list.ts';
  import RowButton from '../RowButton.svelte';
  import { t } from '../../i18n/i18n.ts';

  /** Only one subject, or all of them with the subject written next to each. */
  let { subject, name = '', query = '' }: { subject?: string; name?: string; query?: string } = $props();
  const uid = $props.id();
  loadSubjects();
  void loadSubjectNotes().catch(() => {});

  const today = $derived(dayKey(new Date(clock.now)));
  let only = $state('');
  const own = $derived(byDate(subjectNotes.notes.filter((n) => subject === undefined || subjectKey(n.subject) === subject)));
  const words = $derived(query.toLocaleLowerCase().split(/\s+/).filter(Boolean));
  const notes = $derived(own.filter((n) => (!only || subjectKey(n.subject) === only) && words.every((w) => `${n.subject} ${n.text}`.toLocaleLowerCase().includes(w))));
  /** To narrow it down, the subject with the most notes first. */
  const groups = $derived.by(() => {
    const found = new Map<string, { name: string; n: number }>();
    for (const n of own) if (n.subject) found.set(subjectKey(n.subject), { name: n.subject, n: (found.get(subjectKey(n.subject))?.n ?? 0) + 1 });
    return [...found].map(([key, x]) => ({ key, ...x })).sort((a, b) => b.n - a.n);
  });

  /** Today's subjects are one tap away, and the lesson that is on, or was the last one, is picked already. */
  const lessons = $derived(schoolOn(today, today).filter((l) => l.state !== 'cancelled'));
  const recent = $derived([...new Map(lessons.map((l) => [subjectKey(l.subject), l.subject])).values()]);
  const begun = $derived(lessons.filter((l) => l.start <= timeOf(new Date(clock.now))).at(-1)?.subject ?? '');
  const testOf = (n: SubjectNote) => homework.tasks.find((x) => x.id === n.test);

  let text = $state('');
  let typed = $state<string | null>(null);
  const chosen = $derived(typed ?? begun);
  let editing = $state('');
  const about = $derived(subject === undefined ? chosen : name);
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

<section class="cf-homework-day cf-wide cf-snotes" aria-labelledby="{uid}-title">
  <h2 id="{uid}-title">{t('snotes.title')}</h2>
  <form class="cf-note-new" style={about.trim() ? subjectColor(about) : ''} onsubmit={save}>
    <label class="cf-field"><span>{t('snotes.text')}</span><textarea id="{uid}-text" rows="2" maxlength="1000" placeholder={t('snotes.example')} bind:value={text}></textarea></label>
    {#if subject === undefined}
      <div class="cf-note-for">
        <label class="cf-field"><span>{t('grades.subject')}</span><input type="text" maxlength="60" list="{uid}-subjects" autocomplete="off" bind:value={() => chosen, (v) => (typed = v)} /></label>
        <datalist id="{uid}-subjects">{#each allSubjects() as s (s.key)}<option value={s.name}></option>{/each}</datalist>
        {#if recent.length > 1}
          <div class="cf-note-pick" role="group" aria-label={t('snotes.today')}>
            {#each recent as x (x)}<button type="button" style={subjectColor(x)} aria-pressed={subjectKey(chosen) === subjectKey(x)} aria-label={x} title={x} onclick={() => (typed = x)}>{shortSubject(x)}</button>{/each}
          </div>
        {/if}
      </div>
    {/if}
    {#if found}<label class="check"><input type="checkbox" bind:checked={link} />{t('snotes.about', { test: taskName(found), day: dateText(found.due) })}</label>{/if}
    <div class="cf-actions">
      <button type="submit" class="cf-btn cf-btn-primary" disabled={!ready}>{t(editing ? 'common.save' : 'snotes.add')}</button>
      {#if editing}<button type="button" class="cf-btn cf-btn-ghost" onclick={() => { editing = ''; text = ''; }}>{t('common.cancel')}</button>{/if}
    </div>
  </form>
  {#if subject === undefined && groups.length > 1}
    <div class="cf-note-filter" role="group" aria-label={t('snotes.filter')}>
      <button type="button" aria-pressed={only === ''} onclick={() => (only = '')}>{t('snotes.all')} <span>{own.length}</span></button>
      {#each groups as g (g.key)}<button type="button" style={subjectColor(g.name)} aria-pressed={only === g.key} onclick={() => (only = only === g.key ? '' : g.key)}><span class="cf-dot" aria-hidden="true"></span>{g.name} <span>{g.n}</span></button>{/each}
    </div>
  {/if}
  {#if notes.length > 0}
    <ul class="cf-notecards">
      {#each notes as n (n.id)}
        {@const test = testOf(n)}
        <li data-testid="subject-note" style={n.subject ? subjectColor(n.subject) : ''}>
          <p class="cf-note-head">{#if subject === undefined && n.subject}<a href="#/subjects/{encodeURIComponent(subjectKey(n.subject))}">{n.subject}</a>{/if}<span>{dateText(n.date)}</span></p>
          <p class="cf-note-text">{n.text}</p>
          <div class="cf-note-foot">
            {#if test}<a href={test.study ? `#/homework/plan/${encodeURIComponent(test.id)}` : `#/calendar/${test.due}`}>{t('snotes.for', { test: taskName(test), day: dateText(test.due) })}</a>{/if}
            <span class="cf-grades-do">
              <RowButton icon="edit" label={t('mycards.editLabel', { card: n.text.slice(0, 60) })} onclick={() => edit(n)} />
              <RowButton icon="trash" label={t('mycards.deleteLabel', { card: n.text.slice(0, 60) })} onclick={() => remove(n)} />
            </span>
          </div>
        </li>
      {/each}
    </ul>
  {:else if own.length > 0}<p role="status">{t('snotes.none')}</p>{/if}
</section>
