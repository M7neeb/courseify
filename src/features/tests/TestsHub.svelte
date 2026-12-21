<script lang="ts">
  // The Tests page. One test for now; the main IQ result sits on its entry once there is one.
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { iq, loadIq } from '../../core/iq/iqStore.svelte.ts';
  import { mainAttempt, overallResult, unfinishedAttempt, partNumber } from '../../core/iq/attempt.ts';
  import { loadBank } from '../../core/iq/bank.ts';
  import { dateText, iqText } from './format.ts';

  onMount(() => void loadIq());

  const main = $derived(mainAttempt(iq.record.attempts));
  const result = $derived(main ? overallResult(main, loadBank()) : null);
  const open = $derived(unfinishedAttempt(iq.record.attempts));
</script>

<section class="cf-tests">
  <header class="cf-tests-head">
    <h1>{t('tests.title')}</h1>
    <p class="cf-tests-lead">{t('tests.lead')}</p>
  </header>

  <ul class="cf-tests-list">
    <li class="cf-tests-entry" data-testid="iq-card">
      <h2><a href="#/tests/iq">{t('tests.iq.title')}</a></h2>
      <p>{t('tests.iq.text')}</p>
      {#if main && result}
        <p class="cf-tests-result">{t('tests.iq.resultLine', { date: dateText(main.finishedAt!), iq: iqText(result), low: result.low, high: result.high })}</p>
      {:else if open}
        <p class="cf-tests-note">{t('tests.iq.openLine', { n: partNumber(open) })}</p>
      {/if}
      <p class="cf-tests-meta">{t('tests.iq.meta')}</p>
    </li>
  </ul>
</section>
