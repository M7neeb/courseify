<script lang="ts">
  // The year in squares, one a day: the more was done, the stronger the colour. Time with the focus
  // timer counts as well as points.
  import { activityWeeks } from '../core/activity.ts';
  import { app } from '../core/state.svelte.ts';
  import { t } from '../i18n/i18n.ts';

  let { today }: { today: string } = $props();
  const locale = $derived(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB');
  const date = (day: string) => new Date(`${day}T12:00:00`);
  const weeks = $derived(activityWeeks(today));
  const months = $derived(
    weeks.map((week, i) => {
      const month = date(week[0]!).getMonth();
      return i > 0 && date(weeks[i - 1]![0]!).getMonth() === month ? '' : date(week[0]!).toLocaleDateString(locale, { month: 'short' });
    })
  );
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  /** 0 = nothing, 4 = a lot. Ten minutes at the desk weigh as much as two right answers. */
  function level(day: string): number {
    const a = app.activity[day];
    const n = (a?.xp ?? 0) + (a?.focus ?? 0) * 2;
    return n <= 0 ? 0 : n < 20 ? 1 : n < 60 ? 2 : n < 140 ? 3 : 4;
  }
  function what(day: string): string {
    const a = app.activity[day];
    const name = date(day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
    return t('stats.activityTooltip', { date: name, xp: a?.xp ?? 0 }) + (a?.focus ? t('stats.activityMinutes', { n: a.focus }) : '');
  }
  // The newest days are on the right; on a narrow screen it starts there.
  const toEnd = (node: HTMLElement) => void (node.scrollLeft = node.scrollWidth);
  let picked = $state('');
</script>

<!-- It scrolls sideways on phones; keyboard users need to reach it to scroll it. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="activity-scroll" {@attach toEnd} tabindex="0" role="region" aria-label={t('stats.activity')}>
  <div class="activity-chart" role="group" aria-label={t('stats.dayView')}>
    <div class="activity-weekdays" aria-hidden="true">{#each DAYS as d, i (d)}<span>{i % 2 === 0 ? t(`stats.weekday${d}`) : ''}</span>{/each}</div>
    <div class="activity-calendar">
      <div class="activity-months" aria-hidden="true">{#each months as month, i (i)}<span style:grid-column={String(i + 1)}>{month}</span>{/each}</div>
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="activity-weeks" onclick={(e) => (picked = (e.target as HTMLElement).dataset.day ?? '')}>
        {#each weeks as week (week[0])}
          <div class="activity-week">
            {#each week as day (day)}<span class="day-square" class:picked={picked === day} role="img" data-day={day} data-level={level(day)} title={what(day)} aria-label={what(day)} aria-hidden={day > today}></span>{/each}
          </div>
        {/each}
      </div>
    </div>
  </div>
</div>
<p class="cf-muted cf-small cf-year-legend">{#if picked}<span role="status">{what(picked)}</span>{:else}{t('stats.legendLess')} {#each [0, 1, 2, 3, 4] as n (n)}<span class="day-square" data-level={n}></span> {/each}{t('stats.legendMore')}{/if}</p>
