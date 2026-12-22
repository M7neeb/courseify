<script lang="ts">
  // All subjects with where they stand. The list makes itself from the timetable, homework, tests and marks.
  import { dayKey } from '../../core/activity.ts';
  import { grades } from '../../core/gradesStore.svelte.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { withUnit } from '../../ui/grades/format.ts';
  import Awaiting from '../../ui/grades/Awaiting.svelte';
  import { dayName } from '../../ui/homework/days.ts';
  import { whenText } from '../../ui/homework/plan.ts';
  import { allSubjects, loadSubjects } from '../../ui/subjects/list.ts';
  import { subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { aboutSubject } from './about.ts';
  import { t } from '../../i18n/i18n.ts';

  loadSubjects();
  const now = $derived(new Date(clock.now));
  const today = $derived(dayKey(now));
  const subjects = $derived(allSubjects().map((s) => aboutSubject(s, now)));
</script>

<section class="stack cf-homework cf-subjects">
  <div class="page-head">
    <div class="page-title-group">
      <h1>{t('subjects.title')}</h1>
      <p class="muted page-intro">{t('subjects.intro')}</p>
    </div>
  </div>
  <Awaiting />
  {#if subjects.length > 0}
    <ul class="cf-subject-list">
      {#each subjects as s (s.key)}
        <li>
          <a href="#/subjects/{encodeURIComponent(s.key)}" data-testid="subject" style={subjectColor(s.name)}>
            <span class="cf-swatch" aria-hidden="true"></span>
            <span class="cf-task-text">
              <strong>{s.name}</strong>
              <span class="cf-muted cf-small">{[s.tests[0] ? whenText(s.tests[0].due, today) : '', s.homework.length > 0 ? t(s.homework.length === 1 ? 'subjects.homeworkOne' : 'subjects.homework', { n: s.homework.length }) : '', s.next ? t('subjects.nextShort', { day: dayName(s.next.day, today), time: s.next.start }) : ''].filter(Boolean).join(', ') || t('subjects.quiet')}</span>
            </span>
            {#if s.marks[0]}<span class="cf-subject-mark">{withUnit(s.marks[0].average, s.marks[0].scale)}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {:else if grades.loaded && homework.loaded}
    <p>{t('subjects.none')}</p>
    <div class="cf-actions"><a class="cf-btn cf-btn-primary" href="#/school">{t('calendar.school')}</a><a class="cf-btn cf-btn-secondary" href="#/timetable">{t('subjects.typeTimetable')}</a></div>
  {/if}
</section>
