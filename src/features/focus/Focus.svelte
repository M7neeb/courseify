<script lang="ts">
  // The focus timer: pick a length, study, take a break. The clock also shows in the header.
  import { app } from '../../core/state.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dayKey, lastDays } from '../../core/activity.ts';
  import { BREAK_LENGTHS, clockText, KEEP_MINUTES, WORK_LENGTHS } from '../../core/focus.ts';
  import { focus, startFocus, stopFocus } from '../../core/focusStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const today = $derived(dayKey(new Date(clock.now)));
  const week = $derived(lastDays(today, 7).reduce((n, d) => n + (app.activity[d]?.focus ?? 0), 0));
  const breaks = $derived(focus.ended?.kind === 'work' && focus.ended.kept > 0);
</script>

<section class="stack cf-focus">
  <div class="page-head">
    <div class="page-title-group">
      <h1>{t('focus.title')}</h1>
      <p class="muted page-intro">{t('focus.intro')}</p>
    </div>
  </div>

  {#if focus.run}
    <div class="cf-focus-now">
      <p class="muted">{t(focus.run.kind === 'work' ? 'focus.working' : 'focus.resting')}</p>
      <p class="cf-focus-clock" role="timer" data-testid="focus-clock">{clockText(focus.left)}</p>
      <div class="cf-focus-line" aria-hidden="true"><span style:transform="scaleX({1 - focus.left / (focus.run.minutes * 60_000)})"></span></div>
      <button type="button" class="btn" onclick={stopFocus}>{t(focus.run.kind === 'work' ? 'focus.stop' : 'focus.endBreak')}</button>
    </div>
  {:else}
    {#if focus.ended}
      <p role="status" class="cf-focus-ended">
        {focus.ended.kind === 'break' ? t('focus.breakOver') : focus.ended.kept > 0 ? t('focus.kept', { n: focus.ended.kept }) : t('focus.tooShort', { n: KEEP_MINUTES })}
      </p>
    {/if}
    {#if breaks}
      <div class="cf-focus-pick" role="group" aria-label={t('focus.takeBreak')}>
        <h2>{t('focus.takeBreak')}</h2>
        {#each BREAK_LENGTHS as n (n)}<button type="button" class="btn" onclick={() => startFocus(n, 'break')}>{t('focus.minutes', { n })}</button>{/each}
      </div>
    {/if}
    <div class="cf-focus-pick" role="group" aria-label={t('focus.pick')}>
      <h2>{t('focus.pick')}</h2>
      {#each WORK_LENGTHS as n (n)}<button type="button" class="btn" class:primary={n === 25 && !breaks} onclick={() => startFocus(n)}>{t('focus.minutes', { n })}</button>{/each}
    </div>
  {/if}

  <dl class="cf-focus-sums">
    <div><dt>{t('focus.today')}</dt><dd data-testid="focus-today">{t('focus.minutes', { n: app.activity[today]?.focus ?? 0 })}</dd></div>
    <div><dt>{t('focus.week')}</dt><dd>{t('focus.minutes', { n: week })}</dd></div>
  </dl>
  <p class="muted small">{t('focus.note', { n: KEEP_MINUTES })}</p>
</section>
