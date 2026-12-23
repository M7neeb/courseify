<script lang="ts">
  // The top of Home: the day in large, what it holds in a sentence, and how the learner is doing.
  // Every theme sets it in its own way (styles/look.css).
  import CountUp from '../CountUp.svelte';
  import { app } from '../../core/state.svelte.ts';
  import { minutesFor } from '../../core/studyPlan.ts';
  import { duration, type DayInfo } from '../calendar/day.ts';
  import { taskName } from '../homework/plan.ts';
  import { t } from '../../i18n/i18n.ts';

  let { info, weeks, level, points, next, tally, news }: { info: DayInfo; weeks: number; level: number; points: number; next: number; tally: boolean; news: string } = $props();

  const german = $derived(app.settings.uiLanguage === 'de');
  const locale = $derived(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB');
  const date = $derived(new Date(`${info.day}T12:00:00`));
  const part = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString(locale, options);
  const line = $derived.by(() => {
    const lessons = info.school.filter((l) => l.state !== 'cancelled');
    const test = info.tests.find((x) => !x.done);
    const out = [
      test ? t('mast.test', { test: taskName(test) }) : '',
      lessons.length > 0 ? t('mast.school', { to: lessons.reduce((m, l) => (l.end > m ? l.end : m), '') }) : '',
      info.toDo.length > 0 ? t(info.toDo.length === 1 ? 'mast.taskOne' : 'mast.tasks', { n: info.toDo.length }) : '',
      info.minutes > 0 ? t('mast.study', { time: duration(info.minutes) }) : ''
    ].filter(Boolean);
    return out.length > 0 ? out.join(', ') : t(minutesFor(app.settings.studyTime, info.day, app.settings.studyToday) > 0 ? 'mast.open' : 'mast.free');
  });
</script>

<header class="cf-mast">
  <h1 id="home-calendar">
    <span class="cf-mast-weekday">{part({ weekday: 'long' })}{#if german}<span class="cf-mast-dot">,</span>{/if}</span>{' '}<span class="cf-mast-date"><span class="cf-mast-number">{info.day.slice(8).replace(/^0/, '')}{#if german}<span class="cf-mast-dot">.</span>{/if}</span>{' '}<span class="cf-mast-month">{part({ month: 'long' })}</span></span>
  </h1>
  <p class="cf-mast-line">{line}</p>
  {#if tally}
    <p class="cf-mast-tally">
      {#if weeks > 0}<span><CountUp id="home.weeks" value={weeks} /> {t(weeks === 1 ? 'mast.weekOne' : 'mast.weeks')}</span>{/if}
      <a href="#/stats" title={t('home.levelInfo', { n: next })}>{t('home.level', { n: level })}</a>
      <a href="#/stats"><span class="cf-points"><CountUp id="home.xp" value={points} format={(n) => n.toLocaleString(app.settings.uiLanguage)} /></span> {t('stats.xp')}</a>
    </p>
  {/if}
  <p class="cf-mast-news" role="status">{#if news}<a href="#/stats">{news}</a>{/if}</p>
</header>
