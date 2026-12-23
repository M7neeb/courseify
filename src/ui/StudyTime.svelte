<script lang="ts">
  // Minutes on the focus timer over the last seven days, one bar a day in the colours of the subjects.
  import { dayKey, lastDays } from '../core/activity.ts';
  import { focusBySubject } from '../core/focus.ts';
  import { app } from '../core/state.svelte.ts';
  import { today as clock } from '../core/today.svelte.ts';
  import { allSubjects, loadSubjects } from './subjects/list.ts';
  import { subjectColor } from './subjects/color.svelte.ts';
  import { t } from '../i18n/i18n.ts';

  loadSubjects();
  const names = $derived(new Map(allSubjects().map((s) => [s.key, s.name])));
  const days = $derived(
    lastDays(dayKey(new Date(clock.now)), 7)
      .map((day) => ({ day, minutes: app.activity[day]?.focus ?? 0, parts: focusBySubject([app.activity[day]]) }))
      .sort((a, b) => a.day.localeCompare(b.day))
  );
  const most = $derived(Math.max(...days.map((d) => d.minutes)));
  const total = $derived(days.reduce((n, d) => n + d.minutes, 0));
  const bySubject = $derived(focusBySubject(days.map((d) => app.activity[d.day])));
  const other = $derived(total - bySubject.reduce((n, s) => n + s.minutes, 0));
  const locale = $derived(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB');
  const weekday = (day: string, style: 'short' | 'long') => new Date(`${day}T12:00:00`).toLocaleDateString(locale, { weekday: style });
</script>

{#if total > 0}
  <div class="cf-study-time">
  <ol class="cf-time-days">
    {#each days as d (d.day)}
      <li>
        <span class="sr-only">{weekday(d.day, 'long')}: {t('focus.minutes', { n: d.minutes })}</span>
        <span class="cf-time-n" aria-hidden="true">{d.minutes || ''}</span>
        <span class="cf-time-bar" aria-hidden="true" style:height="{(d.minutes / most) * 100}%">
          {#each d.parts as p (p.key)}<span style="{subjectColor(p.name)}; flex-grow: {p.minutes}"></span>{/each}
          {#if d.minutes > d.parts.reduce((n, p) => n + p.minutes, 0)}<span class="plain" style="flex-grow: {d.minutes - d.parts.reduce((n, p) => n + p.minutes, 0)}"></span>{/if}
        </span>
        <span class="cf-time-day" aria-hidden="true">{weekday(d.day, 'short')}</span>
      </li>
    {/each}
  </ol>
  {#if bySubject.length > 0}
    <section aria-label={t('focus.bySubject')}>
    <ul class="cf-focus-subjects">
      {#each bySubject as s (s.key)}<li><a href="#/subjects/{encodeURIComponent(s.key)}" style={subjectColor(s.name)}><span class="cf-dot" aria-hidden="true"></span>{names.get(s.key) ?? s.name}</a><span>{t('focus.minutes', { n: s.minutes })}</span></li>{/each}
      {#if other > 0}<li><span>{t('focus.noSubject')}</span><span>{t('focus.minutes', { n: other })}</span></li>{/if}
    </ul>
    </section>
  {/if}
  </div>
{/if}
