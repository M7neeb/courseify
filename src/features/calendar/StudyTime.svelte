<script lang="ts">
  // How long the learner wants to study on each weekday.
  import { app, updateSettings } from '../../core/state.svelte.ts';
  import { duration } from '../../ui/calendar/day.ts';
  import { weekdayName } from '../../ui/homework/days.ts';
  import { t } from '../../i18n/i18n.ts';

  const CHOICES = [0, 15, 30, 45, 60, 90, 120, 180];
  function change(day: number, minutes: number) {
    void updateSettings({ studyTime: app.settings.studyTime.map((n, i) => (i === day ? minutes : n)) });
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
</details>
