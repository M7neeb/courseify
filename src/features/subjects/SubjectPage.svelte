<script lang="ts">
  // One subject with everything that belongs to it: marks, tests, homework, the course to learn with and its notes.
  import { dayKey, lastDays } from '../../core/activity.ts';
  import { focusBySubject } from '../../core/focus.ts';
  import { focus, startFocus } from '../../core/focusStore.svelte.ts';
  import { addMark, trend, type NewMark } from '../../core/grades.ts';
  import { changeMarks, grades } from '../../core/gradesStore.svelte.ts';
  import { readiness } from '../../core/goals.ts';
  import { loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { subjectIn, subjectKey } from '../../core/subjects.ts';
  import { collectNotes } from '../../core/notes.ts';
  import { app, displayTitle, navigate, showToast } from '../../core/state.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import Awaiting from '../../ui/grades/Awaiting.svelte';
  import { withUnit } from '../../ui/grades/format.ts';
  import MarkForm from '../../ui/grades/MarkForm.svelte';
  import SubjectMarks from '../../ui/grades/SubjectMarks.svelte';
  import { dayName } from '../../ui/homework/days.ts';
  import { taskName } from '../../ui/homework/plan.ts';
  import TaskLine from '../../ui/homework/TaskLine.svelte';
  import { school, schoolCourses } from '../../core/schoolStore.svelte.ts';
  import CourseArt from '../../ui/courses/CourseArt.svelte';
  import Rooms from '../../ui/school/Rooms.svelte';
  import { subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { isEmptyPage, notebooks } from '../../core/pages.ts';
  import { loadPages, notePages } from '../../core/pagesStore.svelte.ts';
  import PageList from '../../ui/notebook/PageList.svelte';
  import { bookHref, startPage } from '../../ui/notebook/start.ts';
  import ColorPicker from '../../ui/subjects/ColorPicker.svelte';
  import SubjectNotes from '../../ui/subjects/SubjectNotes.svelte';
  import { allSubjects, loadSubjects } from '../../ui/subjects/list.ts';
  import { aboutSubject } from './about.ts';
  import { drillShelfOf } from '../../core/places.ts';
  import { readySubject } from '../../core/testMaterial.ts';
  import { shelfOf } from '../../core/formulas/find.ts';
  import { t } from '../../i18n/i18n.ts';

  let { subjectId }: { subjectId: string } = $props();
  loadSubjects();
  const now = $derived(new Date(clock.now));
  const today = $derived(dayKey(now));
  const info = $derived(allSubjects().find((s) => s.key === subjectId));
  const s = $derived(info && aboutSubject(info, now));
  const notes = $derived(s?.course ? (collectNotes([s.course], app.progress, displayTitle)[0]?.entries.length ?? 0) : 0);
  const ready = $derived(s?.course ? readiness(s.course, app.progress[s.course.id], app.mastery[s.course.id], now) : 0);
  void loadOwnCards().catch(() => {});
  const decks = $derived([...new Set(own.cards.map((c) => c.deck))].filter((d) => subjectKey(d) === subjectId));
  // A room belongs to the subject its name speaks of.
  const rooms = $derived(info ? schoolCourses().filter((c) => subjectIn(c.name, allSubjects()) === info.name) : []);
  const teachers = $derived([...new Set(Object.values(school.state).flatMap((x) => x.data.lessons).filter((l) => l.teacher && l.state !== 'changed' && subjectKey(l.subject) === subjectId).map((l) => l.teacher!))].slice(0, 3));
  const studied = $derived(focusBySubject(lastDays(today, 7).map((d) => app.activity[d])).find((x) => x.key === subjectId)?.minutes ?? 0);
  let adding = $state(false);

  function study(name: string) {
    focus.subject = name;
    if (!focus.run) startFocus(25);
    navigate({ name: 'focus' });
  }

  /** The last mark was clearly worse than the ones before. */
  const slipped = $derived.by(() => {
    const m = s?.marks[0];
    const last = m && trend(m.marks, app.settings.written[m.key]).at(-1);
    if (!m || !last || last.before === null) return false;
    const worse = (last.mark.value - last.before) * (m.scale === 'marks' ? 1 : -1);
    return worse >= { marks: 0.7, points: 2, percent: 12 }[m.scale];
  });

  void loadPages().catch(() => {});
  const pages = $derived(notebooks(notePages.pages.filter((p) => !isEmptyPage(p))).find((b) => b.key === s?.key)?.pages ?? []);
  const AHEAD = 5;
  let allOpen = $state(false);
  const ahead = $derived(s ? [...s.tests, ...s.homework] : []);

  async function add(mark: NewMark) {
    await changeMarks((all) => addMark(all, mark));
    adding = false;
    showToast(t('grades.added', { subject: mark.subject.trim() }));
  }
</script>

<section class="stack cf-homework cf-grades cf-subject">
  <p class="cf-testplan-back"><a href="#/subjects">{t('subjects.all')}</a></p>
  {#if s}
    <div class="page-head cf-subject-head" style={subjectColor(s.name)}>
      <div class="page-title-group">
        <h1>{s.name}</h1>
        {#if teachers.length > 0}<p class="muted page-intro">{teachers.join(', ')}</p>{/if}
        {#if s.next}<p class="muted page-intro">{t('subjects.next', { day: dayName(s.next.day, today), time: s.next.start })}{#if s.next.room}, {t('timetable.inRoom', { room: s.next.room })}{/if}</p>{/if}
      </div>
      <CourseArt course={{ id: '', title: s.name }} />
    </div>
    <ColorPicker subject={s.key} name={s.name} />
    <section class="cf-subject-learn" aria-labelledby="subject-learn" style={subjectColor(s.name)}>
      <h2 id="subject-learn" class="sr-only">{t('subjects.learn')}</h2>
      {#if slipped}<p>{t('subjects.slipped')}</p>{/if}
      {#if s.course}
        <a class="cf-subject-lesson" href="#/course/{encodeURIComponent(s.course.id)}">
          <CourseArt course={s.course} />
          <span><strong>{displayTitle(s.course)}</strong><span class="cf-progress" aria-hidden="true"><span style:width={ready + '%'}></span></span><span class="cf-muted cf-small">{t('testplan.ready', { n: ready })}</span></span>
        </a>
      {/if}
      <div class="cf-subject-ways">
        <button type="button" class="cf-btn cf-btn-primary" onclick={() => study(s.name)}>{t(focus.run ? 'subjects.timerOpen' : 'subjects.timer')}</button>
        {#each decks as deck (deck)}<a class="cf-btn cf-btn-secondary" href="#/my-cards/deck/{encodeURIComponent(deck)}">{decks.length === 1 ? t('mycards.title') : t('subjects.cards', { deck })}</a>{/each}
        {#if shelfOf(s.name)}<a class="cf-btn cf-btn-secondary" href="#/formulas">{t('formulas.title')}</a><a class="cf-btn cf-btn-secondary" href="#/calc">{t('calc.title')}</a>{/if}
        {#if drillShelfOf(s.name)}<a class="cf-btn cf-btn-secondary" href="#/drills/in-{drillShelfOf(s.name)}">{t('drills.nav')}</a>{/if}
        {#if readySubject(s.name)}<a class="cf-btn cf-btn-secondary" href="#/my-cards/ready/in-{encodeURIComponent(readySubject(s.name))}">{t('ready.title')}</a>{/if}
        {#if notes > 0}<a class="cf-btn cf-btn-secondary" href="#/notes">{t(notes === 1 ? 'subjects.notesOne' : 'subjects.notes', { n: notes })}</a>{/if}
      </div>
      <p class="cf-muted cf-small">{studied > 0 ? t('subjects.studied', { n: studied }) : t('subjects.notStudied')}</p>
    </section>
    <Awaiting subject={s.key} />
    <div class="cf-subject-cols">
    <div class="stack">

    {#if s.tests.length + s.homework.length > 0}
      <section class="cf-homework-day" aria-labelledby="subject-open">
        <h2 id="subject-open">{t('homework.comingUp')}</h2>
        <ul class="cf-tasklist">
          {#each allOpen ? ahead : ahead.slice(0, AHEAD) as task (task.id)}
            <li><TaskLine {task} bare when={dayName(task.due, today)}><span class="cf-grades-do">{#if task.kind === 'test'}{#if task.study}<a class="cf-link" href="#/homework/plan/{encodeURIComponent(task.id)}" aria-label={t('testplan.openFor', { test: taskName(task) })}>{t('testplan.link')}</a>{:else}<a class="cf-link" href="#/calendar/{task.due}">{t('subjects.planIt')}</a>{/if}{/if}</span></TaskLine></li>
          {/each}
        </ul>
        {#if ahead.length > AHEAD}<button type="button" class="cf-link" onclick={() => (allOpen = !allOpen)}>{allOpen ? t('home.showLess') : t('homework.more', { n: ahead.length - AHEAD })}</button>{/if}
      </section>
    {/if}

    {#each s.marks as m (m.scale)}
      <section class="cf-grades-subject" aria-label={t('grades.title')} data-testid="subject-marks">
        <header>
          <h2>{t('grades.title')}</h2>
          <p><span class="cf-muted cf-small">{t('grades.average')}</span> <strong>{withUnit(m.average, m.scale)}</strong></p>
        </header>
        <SubjectMarks subject={m} first={3} />
      </section>
    {/each}
    {#if grades.loaded}
      {#if adding}<MarkForm start={{ subject: s.name, name: '', date: today }} onSave={add} onCancel={() => (adding = false)} />
      {:else}<div class="cf-actions"><button type="button" class="cf-btn cf-btn-secondary" onclick={() => (adding = true)}>{t('grades.new')}</button></div>{/if}
    {/if}

    <section class="cf-homework-day cf-wide" aria-labelledby="subject-pages">
      <h2 id="subject-pages"><a href={bookHref(s.name)}>{t('pages.book')}</a></h2>
      {#if pages.length > 0}<PageList pages={pages.slice(0, 3)} />{:else}<p class="cf-muted">{t('pages.emptyBook')}</p>{/if}
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-secondary" onclick={() => s && void startPage(s.name)}>{t('pages.new')}</button>{#if pages.length > 3}<a class="cf-btn cf-btn-ghost" href={bookHref(s.name)}>{t('pages.count', { n: pages.length })}</a>{/if}</div>
    </section>
    <SubjectNotes subject={s.key} name={s.name} />

    </div>
    <div class="stack">
    {#if rooms.length > 0}
      <section class="cf-homework-day cf-wide" aria-labelledby="subject-rooms">
        <h2 id="subject-rooms">{t('rooms.title')}</h2>
        <Rooms {rooms} open={rooms.length === 1} />
      </section>
    {/if}

    </div>
    </div>
  {:else if grades.loaded}
    <h1>{t('subjects.gone')}</h1>
    <p>{t('subjects.goneText')}</p>
  {/if}
</section>
