<script lang="ts">
  // "Less time today?": how much studying fits into this one day. The plan spreads the rest over the
  // days that are left.
  import { minutesFor } from '../../core/studyPlan.ts';
  import { app, updateSettings } from '../../core/state.svelte.ts';
  import { duration } from '../calendar/day.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `minutes` is what the plan has for today. */
  let { today, minutes }: { today: string; minutes: number } = $props();
  const usual = $derived(minutesFor(app.settings.studyTime, today));
  const own = $derived(app.settings.studyToday?.day === today ? app.settings.studyToday.minutes : null);
  /** On a day off there is nothing to change. */
  const works = $derived(usual > 0 && !app.settings.restDays.includes(new Date(`${today}T12:00:00`).getDay()));
  const choices = $derived([...new Set([0, 15, 30, 60, 90, usual])].filter((n) => n !== usual).sort((a, b) => a - b));
  const name = (n: number) => (n === 0 ? t('today.none') : duration(n));
  /** For a test tomorrow there is no later day. */
  const stays = $derived(own !== null && minutes > own + 5);
  let open = $state(false);

  async function pick(n: number | null) {
    await updateSettings({ studyToday: n === null ? null : { day: today, minutes: n } });
    open = false;
  }
</script>

{#if works && (minutes > 0 || own !== null)}
  <div class="cf-time-today">
    {#if own !== null}
      <p>{stays ? t('today.stays', { time: duration(minutes) }) : own === 0 ? t('today.setNone') : t('today.set', { time: duration(own) })} <button type="button" class="cf-link" onclick={() => pick(null)}>{t('today.usual')}</button></p>
    {:else}
      <button type="button" class="cf-link" aria-expanded={open} onclick={() => (open = !open)}>{t('today.ask')}</button>
      {#if open}
        <div role="group" aria-label={t('today.pick')}>
          <p class="cf-muted cf-small">{t('today.hint', { time: duration(usual) })}</p>
          {#each choices as n (n)}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => pick(n)}>{name(n)}</button>{/each}
        </div>
      {/if}
    {/if}
  </div>
{/if}
