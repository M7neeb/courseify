<script lang="ts">
  // How long the learner wants to study on each weekday.
  import type { DayPrefs } from '../../core/dayPlan.ts';
  import { app, updateSettings } from '../../core/state.svelte.ts';
  import { duration } from '../../ui/calendar/day.ts';
  import { weekdayName } from '../../ui/homework/days.ts';
  import { t } from '../../i18n/i18n.ts';

  const CHOICES = [0, 15, 30, 45, 60, 90, 120, 180];
  function change(day: number, minutes: number) {
    void updateSettings({ studyTime: app.settings.studyTime.map((n, i) => (i === day ? minutes : n)) });
  }
  const times = $derived(app.settings.dayTimes);
  function set(change: Partial<DayPrefs>) {
    const next = { ...$state.snapshot(times), ...change };
    // An emptied field is not a time.
    if (Number.isFinite(next.way) && next.from && next.freeFrom && next.to) void updateSettings({ dayTimes: { ...next, way: Math.min(240, Math.max(0, Math.round(next.way))) } });
  }
</script>

<details class="cf-cal-time">
  <summary>{t('calendar.studyTime')}</summary>
  <p class="cf-muted">{t('calendar.studyTimeHint')}</p>
  <div class="cf-cal-time-days">
    {#each [1, 2, 3, 4, 5, 6, 7] as day (day)}
      {@const at = day % 7}
      {@const now = app.settings.studyTime[at] ?? 45}
      <label class="cf-field"><span>{weekdayName(day)}</span>
        {#if app.settings.restDays.includes(at)}<span class="cf-cal-rest">{t('calendar.restDay')}</span>
        {:else}
          <select value={now} onchange={(e) => change(at, Number(e.currentTarget.value))}>
            {#each [...new Set([...CHOICES, now])].sort((a, b) => a - b) as n (n)}<option value={n}>{n === 0 ? t('calendar.noStudy') : duration(n)}</option>{/each}
          </select>
        {/if}
      </label>
    {/each}
  </div>
  <div class="cf-cal-time-days">
    <label class="cf-field"><span>{t('times.way')}</span><input type="number" min="0" max="240" step="5" inputmode="numeric" value={times.way} onchange={(e) => set({ way: e.currentTarget.valueAsNumber })} /></label>
    <label class="cf-field"><span>{t('times.from')}</span><input type="time" value={times.from} onchange={(e) => set({ from: e.currentTarget.value })} /></label>
    <label class="cf-field"><span>{t('times.freeFrom')}</span><input type="time" value={times.freeFrom} onchange={(e) => set({ freeFrom: e.currentTarget.value })} /></label>
    <label class="cf-field"><span>{t('times.to')}</span><input type="time" value={times.to} onchange={(e) => set({ to: e.currentTarget.value })} /></label>
  </div>
</details>
