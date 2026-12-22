<script lang="ts">
  // Before a test: what to expect, the age band, then Start (or Continue for a test left open).
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { app } from '../../core/state.svelte.ts';
  import { iq, loadIq, saveAttempt } from '../../core/iq/iqStore.svelte.ts';
  import { mainAttempt, startAttempt, unfinishedAttempt, partNumber, type AgeBand } from '../../core/iq/attempt.ts';
  import type { TestId } from '../../core/iq/plans.ts';
  import { loadBank } from '../../core/iq/bank.ts';

  let { test }: { test: TestId } = $props();

  const AGES: AgeBand[] = ['under16', '16-24', '25-39', '40-59', '60+'];

  onMount(() => void loadIq());

  let age = $state<AgeBand | ''>('');
  let starting = $state(false);
  const open = $derived(iq.loaded ? unfinishedAttempt(iq.record.attempts, test) : undefined);

  async function start() {
    if (!age || starting) return;
    starting = true;
    const a = startAttempt(loadBank(), app.settings.uiLanguage, age, new Set(iq.record.seen), Math.random, new Date(), test);
    await saveAttempt(a);
    location.hash = `#/tests/${test}/run`;
  }
</script>

<section class="cf-tests cf-tests-intro">
  <a class="cf-tests-back" href="#/tests">{t('tests.iq.back')}</a>
  <header class="cf-tests-head">
    <h1>{t(`tests.${test}.title`)}</h1>
    <p class="cf-tests-lead">{t(`tests.${test}.lead`)}</p>
  </header>

  <h2>{t('tests.iq.howTitle')}</h2>
  <ul class="cf-tests-rules">
    {#if test === 'memory'}
      <li>{t('tests.memory.how1')}</li>
      <li>{t('tests.memory.how2')}</li>
      <li>{t('tests.memory.how3')}</li>
    {:else}
      <li>{t('tests.iq.how1')}</li>
      <li>{t('tests.iq.how6')}</li>
      <li>{t('tests.iq.how2')}</li>
      <li>{t('tests.iq.how3')}</li>
      <li>{t('tests.iq.how4')}</li>
      <li>{t('tests.iq.how5')}</li>
    {/if}
  </ul>
  <p>{t('tests.iq.quiet')}</p>

  <div class="cf-tests-go">
    {#if open}
      <p class="cf-tests-note">{open.partOrder.length > 1 ? t('tests.iq.openLine', { n: partNumber(open), total: open.partOrder.length }) : t('tests.hub.openLine')}</p>
      <a class="btn primary" href="#/tests/{test}/run">{t('tests.iq.continue')}</a>
    {:else}
      <label class="cf-tests-field">
        <span>{t('tests.iq.age')}</span>
        <select bind:value={age}>
          <option value="" disabled>{t('tests.iq.ageChoose')}</option>
          {#each AGES as band (band)}
            <option value={band}>{t('tests.iq.age.' + band)}</option>
          {/each}
        </select>
      </label>
      {#if mainAttempt(iq.record.attempts, test)}
        <p class="cf-tests-note">{t('tests.iq.retakeNote')}</p>
      {/if}
      {#if age === 'under16'}
        <p class="cf-tests-note">{t('tests.iq.under16')}</p>
      {/if}
      <button class="btn primary" type="button" disabled={!age || starting || !iq.loaded} onclick={start}>{t('tests.iq.start')}</button>
    {/if}
  </div>

  {#if test !== 'iq'}<p>{t(`tests.${test}.sure`)}</p>{/if}
  <p><a href="#/tests/iq/about">{test === 'iq' ? t('tests.iq.aboutLink') : t('tests.hub.aboutScoring')}</a></p>
</section>
