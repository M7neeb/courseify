<script lang="ts">
  // A week at a glance: XP per day, what was done, and the skills that grew.
  import { app, getCourse } from '../core/state.svelte.ts';
  import { skillTitle } from '../core/mastery.ts';
  import type { WeekReport } from '../core/goals.ts';
  import { t } from '../i18n/i18n.ts';

  let { report, title, ondismiss }: { report: WeekReport; title: string; ondismiss?: () => void } = $props();

  const max = $derived(Math.max(1, ...report.days.map((d) => d.xp)));
  const locale = $derived(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB');
  function dayName(day: string, style: 'short' | 'long' = 'short'): string {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12).toLocaleDateString(locale, { weekday: style });
  }
  const focused = $derived(report.days.reduce((n, d) => n + (app.activity[d.day]?.focus ?? 0), 0));
  const grown = $derived(
    report.stronger.slice(0, 3).map((s) => {
      const course = getCourse(s.courseId);
      return { name: course ? skillTitle(course, s.skillId) : s.skillId, gain: s.after - s.before };
    })
  );
</script>

<section class="cf-report" aria-labelledby="cf-report-title">
  <div class="cf-report-head">
    <h2 id="cf-report-title">{title}</h2>
    {#if ondismiss}<button type="button" class="link small" onclick={ondismiss}>{t('week.dismiss')}</button>{/if}
  </div>
  {#if report.xp === 0 && report.lessons === 0 && report.correct === 0 && focused === 0 && grown.length === 0}
    <p class="cf-report-empty">{t('week.empty')}</p>
  {:else}
    <div class="cf-report-bars" role="img" aria-label={t('week.barsLabel', { xp: report.xp })}>
      {#each report.days as d (d.day)}
        <div class="cf-report-bar">
          <span class="cf-report-fill" class:best={report.bestDay?.day === d.day} style:height={(d.xp / max) * 100 + '%'}></span>
          <span class="cf-report-day">{dayName(d.day)}</span>
        </div>
      {/each}
    </div>
    <ul class="cf-report-stats">
      <li><strong>{report.xp}</strong> {t(report.xp === 1 ? 'week.xpOne' : 'week.xp')}</li>
      <li><strong>{report.correct}</strong> {t(report.correct === 1 ? 'week.correctOne' : 'week.correct')}</li>
      <li><strong>{report.lessons}</strong> {t(report.lessons === 1 ? 'week.lessonsOne' : 'week.lessons')}</li>
      <li><strong>{report.activeDays}</strong> {t(report.activeDays === 1 ? 'week.daysOne' : 'week.days')}</li>
      {#if focused > 0}<li><strong>{focused}</strong> {t(focused === 1 ? 'week.focusOne' : 'week.focus')}</li>{/if}
    </ul>
  {/if}
  {#if report.bestDay}<p class="cf-muted cf-small">{t('week.bestDay', { day: dayName(report.bestDay.day, 'long'), xp: report.bestDay.xp })}</p>{/if}
  {#if report.stronger.length > 0}
    <p class="cf-report-grown-title">{t('week.stronger', { n: report.stronger.length })}</p>
    <ul class="cf-report-grown">
      {#each grown as g, i (i)}<li>{g.name} <span class="cf-muted">+{g.gain}</span></li>{/each}
    </ul>
  {/if}
</section>
