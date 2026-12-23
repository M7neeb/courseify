<script lang="ts">
  import { today as clock } from '../../core/today.svelte.ts';
  import { activeCourses, app, navigate } from '../../core/state.svelte.ts';
  import { computeStats, dayKey, lastDays, xpForLevel, LEVEL_THRESHOLDS } from '../../core/activity.ts';
  import { focusSkills, measuredSkills, progressBySubject, tierSegments, type MasterySummary, type SubjectProgress } from '../../core/progressView.ts';
  import { combine } from '../../core/progressView.ts';
  import { subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { entryModuleId } from '../../core/home.ts';
  import { skillPoints, tierForPoints } from '../../core/mastery.ts';
  import type { Course } from '../../core/types.ts';
  import { calibration } from '../../core/calibration.ts';
  import { shows } from '../../core/layout.ts';
  import MasteryIcon from '../../ui/MasteryIcon.svelte';
  import MasteryLegend from '../../ui/MasteryLegend.svelte';
  import YearSquares from '../../ui/YearSquares.svelte';
  import WeekCard from '../../ui/WeekCard.svelte';
  import StudyTime from '../../ui/StudyTime.svelte';
  import Milestones from '../../ui/Milestones.svelte';
  import { onMount } from 'svelte';
  import { goals, syncMilestones, syncWeek, thisWeekReport } from '../../core/goalsStore.svelte.ts';

  onMount(() => {
    void syncWeek();
    void syncMilestones('progress');
  });
  import CountUp from '../../ui/CountUp.svelte';
  import { t } from '../../i18n/i18n.ts';

  const today = $derived(dayKey(new Date(clock.now)));
  const stats = $derived(computeStats(app.activity, today, app.settings.restDays));
  const atTopLevel = $derived(stats.level >= LEVEL_THRESHOLDS.length);
  const levelBase = $derived(xpForLevel(stats.level));
  const levelNext = $derived(atTopLevel ? levelBase : xpForLevel(stats.level + 1));
  const levelPercent = $derived(
    atTopLevel ? 100 : Math.round(((stats.totalXp - levelBase) / Math.max(1, levelNext - levelBase)) * 100)
  );

  // ---- mastery: subjects -> courses -> units ----
  const active = $derived(activeCourses());
  const subjects = $derived(progressBySubject(active, app.mastery, app.settings.uiLanguage));
  /** What was never opened says nothing about progress, so it waits below. */
  const begun = $derived(subjects.filter((s) => s.summary.points > 0));
  const later = $derived(subjects.filter((s) => s.summary.points === 0));
  /** The courses of a subject that were begun, and the rest; all of them when none was. */
  function parted({ courses, summary }: SubjectProgress) {
    if (summary.points === 0) return { begun: courses, later: [] };
    return { begun: courses.filter((v) => v.summary.points > 0), later: courses.filter((v) => v.summary.points === 0) };
  }
  const studied = $derived(lastDays(today, 7).some((d) => (app.activity[d]?.focus ?? 0) > 0));
  const everything = $derived(combine(subjects.map((s) => s.summary)));
  const focus = $derived(focusSkills(active, app.mastery, 3));

  function titleOf(course: Course): string {
    return app.meta[course.id]?.customTitle || course.title;
  }

  function openCourse(course: Course) {
    const moduleId = entryModuleId(course, app.progress[course.id]);
    if (moduleId) navigate({ name: 'unit', courseId: course.id, moduleId });
    else navigate({ name: 'player', courseId: course.id });
  }

  function openUnit(courseId: string, moduleId: string) {
    navigate({ name: 'unit', courseId, moduleId });
  }

  /** The tier of every measured skill in a unit, in lesson order, for the row of squares. */
  function unitSquares(course: Course, moduleId: string) {
    return measuredSkills(course)
      .filter((skill) => skill.moduleId === moduleId)
      .map((skill) => ({ id: skill.id, title: skill.title ?? skill.id, tier: tierForPoints(skillPoints(app.mastery[course.id], skill.id)) }));
  }

  function proficientUp(summary: MasterySummary): number {
    return summary.counts.proficient + summary.counts.mastered;
  }

  function practise(courseId: string, skillId: string) {
    navigate({ name: 'exercise', courseId, skillId });
  }

  function courseTitleById(id: string): string {
    const course = app.courses.find((c) => c.id === id);
    return course ? titleOf(course) : id;
  }
  const calib = $derived(calibration(Object.values(app.mastery)));
  const deep = $derived(shows(app.settings.layout, 'deepStats'));
</script>

{#snippet tierBar(summary: MasterySummary, label: string)}
  <div class="cf-tierbar" role="img" aria-label={label}>
    {#each tierSegments(summary) as segment (segment.tier)}
      {#if segment.percent > 0}
        <span data-tier={segment.tier} style:width={segment.percent + '%'} title={`${t('mastery.tier.' + segment.tier)}: ${segment.count}`}></span>
      {/if}
    {/each}
  </div>
{/snippet}

{#snippet tierCounts(summary: MasterySummary)}
  <ul class="cf-tiercounts">
    {#each ['mastered', 'proficient', 'familiar', 'attempted', 'not-started'] as const as tier (tier)}
      <li title={t('mastery.tier.' + tier)}><MasteryIcon {tier} size={16} /><span>{summary.counts[tier]}</span><span class="sr-only">{t('mastery.tier.' + tier)}</span></li>
    {/each}
  </ul>
{/snippet}

{#snippet courseRow(view: SubjectProgress['courses'][number])}
  <li>
    <details class="cf-prog-course">
      <summary>
        <span class="cf-course-dot cf-course-dot-small" style={subjectColor(view.course.subject || view.course.title)} aria-hidden="true"></span>
        <span class="cf-prog-course-title">{titleOf(view.course)}</span>
        <span class="cf-prog-course-bar">{@render tierBar(view.summary, `${titleOf(view.course)}: ${view.summary.percent}%`)}</span>
        <span class="cf-percent cf-percent-small">{view.summary.percent}%</span>
      </summary>
      <div class="cf-prog-units">
        {#if view.summary.total === 0}
          <p class="cf-muted cf-small">{t('stats.noSkills')}</p>
        {:else}
          {#each view.units as unit, index (unit.moduleId)}
            {@const squares = unitSquares(view.course, unit.moduleId)}
            <div class="cf-prog-unit">
              <button type="button" class="cf-link" onclick={() => openUnit(view.course.id, unit.moduleId)}>
                {t('unit.heading', { n: index + 1, title: unit.title })}
              </button>
              <span class="cf-skill-squares">
                {#each squares as square (square.id)}
                  <MasteryIcon tier={square.tier} size={18} label={`${square.title}: ${t('mastery.tier.' + square.tier)}`} />
                {/each}
              </span>
              <span class="cf-percent cf-percent-small">{unit.summary.total === 0 ? t('stats.noPractice') : unit.summary.percent + '%'}</span>
            </div>
          {/each}
        {/if}
        <button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => openCourse(view.course)}>{t('library.open')}</button>
      </div>
    </details>
  </li>
{/snippet}

{#snippet subjectCard(subject: SubjectProgress)}
      {@const split = parted(subject)}
      <article class="cf-subject-card">
        <header class="cf-prog-subject-head">
          <div class="cf-subject-name">
            <h3>{subject.subject || t('explore.other')}</h3>
            <span class="cf-muted cf-small">{subject.courses.length === 1 ? t('stats.subjectCourse') : t('stats.subjectCourses', { n: subject.courses.length })}</span>
          </div>
          <span class="cf-percent">{subject.summary.percent}%</span>
        </header>
        {@render tierBar(subject.summary, `${subject.subject || t('explore.other')}: ${subject.summary.percent}%`)}
        {@render tierCounts(subject.summary)}

        <ul class="cf-prog-courses">
          {#each split.begun as view (view.course.id)}{@render courseRow(view)}{/each}
        </ul>
        {#if split.later.length > 0}
          <details class="cf-more cf-prog-later">
            <summary>{t(split.later.length === 1 ? 'stats.coursesLaterOne' : 'stats.coursesLater', { n: split.later.length })}</summary>
            <ul class="cf-prog-courses">{#each split.later as view (view.course.id)}{@render courseRow(view)}{/each}</ul>
          </details>
        {/if}
      </article>
{/snippet}

<section class="cf-progress-page">
  <div class="cf-section-head"><h1>{t('stats.title')}</h1></div>

  {#if goals.loaded}
    <WeekCard report={thisWeekReport()} title={t('week.thisWeek')} />
  {/if}

  {#if studied}
    <section class="cf-prog-section cf-studied" aria-labelledby="stats-time">
      <h2 id="stats-time">{t('stats.time')}</h2>
      <StudyTime />
    </section>
  {/if}

  <div class="cf-overall">
    <p>{t('stats.overallMastery')}: <CountUp id="stats.percent" value={everything.percent} format={(n) => n + '%'} /></p>
    {@render tierBar(everything, t('stats.overallMastery'))}
    <p class="cf-muted cf-small">{t('stats.masteryPoints', { points: everything.points.toLocaleString(app.settings.uiLanguage), max: everything.maxPoints.toLocaleString(app.settings.uiLanguage) })}</p>
  </div>
  <dl class="cf-ledger">
    <div>
      <dt>{t('stats.skillsMastered')}</dt>
      <dd><CountUp id="stats.mastered" value={everything.counts.mastered} /></dd>
      <dd class="cf-muted cf-small cf-ledger-note">{t('stats.proficientLine', { n: proficientUp(everything), total: everything.total })}</dd>
    </div>
    <div>
      <dt>{t('stats.streak')}</dt>
      <dd>{stats.streak === 1 ? t('stats.streakDay') : t('stats.streakDays', { n: stats.streak })}</dd>
      <dd class="cf-muted cf-small cf-ledger-note">{stats.activeDays === 1 ? t('stats.activeDayLine') : t('stats.activeDaysLine', { n: stats.activeDays })}</dd>
    </div>
    <div>
      <dt>{t('stats.level')} {stats.level}</dt>
      <dd><CountUp id="stats.xp" value={stats.totalXp} /> {t('stats.xp')}</dd>
      <dd class="cf-ledger-note"><span class="cf-progress cf-progress-full" role="progressbar" aria-valuenow={stats.totalXp} aria-valuemin={levelBase} aria-valuemax={levelNext} aria-label={`${t('stats.level')} ${stats.level}`}><span style:width={levelPercent + '%'}></span></span></dd>
      <dd class="cf-muted cf-small cf-ledger-note">{atTopLevel ? t('stats.maxLevel') : t('stats.toNextLevel', { n: stats.xpToNext ?? 0, level: stats.level + 1 })}</dd>
    </div>
  </dl>

  {#if deep}
  <section class="cf-prog-section">
    <div class="cf-prog-head">
      <div>
        <h2>{t('stats.bySubject')}</h2>
        <p class="cf-muted cf-small">{t('stats.bySubjectHint')}</p>
      </div>
    </div>
    <MasteryLegend />

    {#if subjects.length === 0}
      <p class="cf-muted">{t('stats.none')}</p>
    {/if}

    {#each begun as subject (subject.subject)}{@render subjectCard(subject)}{/each}
    {#if later.length > 0}
      <details class="cf-more cf-stats-later" open={begun.length === 0}>
        <summary>{t('stats.notBegun', { n: later.length })}</summary>
        {#each later as subject (subject.subject)}{@render subjectCard(subject)}{/each}
      </details>
    {/if}
  </section>
  {/if}

  <section class="cf-prog-section">
    <h2>{t('stats.focus')}</h2>
    <p class="cf-muted cf-small">{t('stats.focusHint')}</p>
    {#if focus.length === 0}
      <p class="cf-card cf-focus-empty">{t('stats.focusEmpty')}</p>
    {:else}
      <ul class="cf-focus-list">
        {#each focus as item (item.courseId + item.skillId)}
          <li>
            <MasteryIcon tier={item.tier} size={24} />
            <div class="cf-focus-text">
              <span class="cf-focus-title">{item.title}</span>
              <span class="cf-muted cf-small">{courseTitleById(item.courseId)}, {t('mastery.tier.' + item.tier)}, {t('stats.points', { points: item.points })}</span>
            </div>
            <button type="button" class="cf-btn cf-btn-primary cf-btn-small" onclick={() => practise(item.courseId, item.skillId)}>{t('stats.practise')}</button>
          </li>
        {/each}
      </ul>
      <p class="cf-small"><a href="#/review">{t('stats.morePractice')}</a></p>
    {/if}
  </section>

  {#if deep}
  <section class="cf-prog-section">
    <h2>{t('stats.calibration')}</h2>
    <p class="cf-muted cf-small">{t('stats.calibrationHint')}</p>
    {#if calib.rows.some((row) => row.percent !== null)}
    <ul class="cf-calibration">
      {#each calib.rows as row (row.confidence)}
        <li>
          <span class="cf-calib-label">{t('quiz.confidence.' + row.confidence)}</span>
          <span class="cf-progress cf-calib-bar" role="progressbar" aria-valuenow={row.percent ?? 0} aria-valuemin="0" aria-valuemax="100" aria-label={t('quiz.confidence.' + row.confidence)}>
            <span style:width={(row.percent ?? 0) + '%'}></span>
          </span>
          <span class="cf-small">{row.percent === null ? t('stats.calibrationNone') : t('stats.calibrationRight', { percent: row.percent, n: row.answers })}</span>
        </li>
      {/each}
    </ul>
    {/if}
    <p class="cf-small">{t('stats.calibration.' + calib.advice)}</p>
  </section>

  <section class="cf-prog-section">
    <h2>{t('stats.activity')}</h2>
    <YearSquares {today} />
    {#if stats.activeDays === 0}
      <p class="cf-muted">{t('stats.noActivity')}</p>
    {/if}
  </section>
  {/if}
  {#if goals.milestones.length > 0}
    <Milestones states={goals.milestones} />
  {/if}
</section>
