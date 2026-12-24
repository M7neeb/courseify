<script lang="ts">
  // After school: what each lesson was about, one line a subject. The list for the next test is made of it.
  import { tick } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { guesses, pass, quiet, readPassed, toAsk } from '../../core/lessonLog.ts';
  import { missedLessons } from '../../core/missed.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { schoolAbsences, schoolCourses } from '../../core/schoolStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { addNote, testFor } from '../../core/subjectNotes.ts';
  import { changeSubjectNotes, loadSubjectNotes, subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { subjectKey } from '../../core/subjects.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { schoolOn } from '../calendar/day.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  void loadSubjectNotes().catch(() => {});
  const KEY = 'courseify.lessonsPassed';
  function read() {
    try {
      return readPassed(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
    } catch {
      return [];
    }
  }
  let passed = $state.raw(read());
  let text = $state('');
  let saving = $state(false);
  let field = $state<HTMLInputElement>();
  const uid = $props.id();

  const now = $derived(new Date(clock.now));
  const today = $derived(dayKey(now));
  const lessons = $derived.by(() => {
    const all = schoolOn(today, today);
    const away = new Set(missedLessons(schoolAbsences(), (day) => (day === today ? all : []), today).map((x) => subjectKey(x.subject)));
    return all.filter((l) => !away.has(subjectKey(l.subject)));
  });
  const left = $derived(subjectNotes.loaded ? toAsk({ day: today, time: timeOf(now), lessons, notes: subjectNotes.notes, passed }) : []);
  const one = $derived(left[0]);
  const ideas = $derived(one ? guesses({ lesson: one, day: today, notes: subjectNotes.notes, tasks: homework.tasks, rooms: schoolCourses() }) : []);

  function skip(subjects: string[]) {
    const keys = subjects.map(subjectKey);
    passed = pass(passed, keys, today);
    text = '';
    try {
      localStorage.setItem(KEY, JSON.stringify(passed));
    } catch {
      /* it is asked again next time */
    }
    const silent = subjects.filter((s) => quiet(subjectKey(s), passed, subjectNotes.notes));
    if (silent.length > 0) showToast(t('lessonlog.quiet', { subjects: silent.join(', ') }));
  }

  async function save(what: string, typed: boolean) {
    const subject = one?.subject;
    if (!subject || !what.trim() || saving) return;
    saving = true;
    const last = left.length === 1;
    try {
      const test = testFor({ subject, text: what }, homework.tasks, today);
      await changeSubjectNotes((all) => addNote(all, { subject, text: what, date: today, ...(test ? { test: test.id } : {}) }));
      text = '';
      if (last) showToast(t('lessonlog.done'));
    } finally {
      saving = false;
    }
    // Who writes goes on writing; after a tap on a suggestion the keyboard stays away.
    await tick();
    if (typed) field?.focus({ preventScroll: true });
  }
</script>

{#if one}
  <section class="cf-lessonlog" style={subjectColor(one.subject)} aria-labelledby="{uid}-title" data-testid="lesson-log">
    <h3 id="{uid}-title">{t('lessonlog.title')}</h3>
    <form onsubmit={(e) => { e.preventDefault(); void save(text, true); }}>
      <label for="{uid}-text" aria-live="polite"><span class="cf-daychip test">{one.subject}</span>{#if left.length > 1}{' '}<span class="cf-muted cf-small">{t('lessonlog.more', { n: left.length - 1 })}</span>{/if}</label>
      <div class="cf-lessonlog-line">
        <input id="{uid}-text" type="text" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder={t('lessonlog.example')} bind:value={text} bind:this={field} />
        <button type="submit" class="cf-btn cf-btn-primary" disabled={!text.trim() || saving}>{t('common.save')}</button>
      </div>
    </form>
    {#if ideas.length > 0}
      <ul aria-label={t('lessonlog.ideas')}>
        {#each ideas as idea (idea)}<li><button type="button" class="cf-btn cf-btn-secondary" disabled={saving} onclick={() => void save(idea, false)}>{idea}</button></li>{/each}
      </ul>
    {/if}
    <p><button type="button" class="cf-link" onclick={() => skip([one.subject])}>{t('lessonlog.nothing')}</button>{#if left.length > 1}<button type="button" class="cf-link" onclick={() => skip(left.map((l) => l.subject))}>{t('lessonlog.notToday')}</button>{/if}</p>
  </section>
{/if}
