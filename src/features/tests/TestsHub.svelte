<script lang="ts">
  // The Tests page: every test with its main result, and all attempts once there is more than one.
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { iq, loadIq } from '../../core/iq/iqStore.svelte.ts';
  import { isMain, overallResult, rawCounts, testOf } from '../../core/iq/attempt.ts';
  import { loadBank } from '../../core/iq/bank.ts';
  import { TEST_LIST } from '../../core/iq/plans.ts';
  import { dateText, scoreText } from './format.ts';
  import TestEntry from './TestEntry.svelte';

  onMount(() => void loadIq());
  const bank = loadBank();

  const all = $derived(iq.record.attempts);
  const finished = $derived(all.filter((a) => a.finishedAt).sort((x, y) => y.finishedAt!.localeCompare(x.finishedAt!)));
</script>

<section class="cf-tests">
  <header class="cf-tests-head">
    <h1>{t('tests.title')}</h1>
    <p class="cf-tests-lead">{t('tests.lead')}</p>
  </header>

  <ul class="cf-tests-list">
    {#each TEST_LIST as id (id)}<TestEntry {id} {bank} />{/each}
  </ul>

  {#if finished.length > 1}
    <h2>{t('tests.hub.historyTitle')}</h2>
    <ul class="cf-tests-history" data-testid="iq-history">
      {#each finished as a (a.id)}
        {@const d = overallResult(a, bank)}
        <li>
          <a href="#/tests/{testOf(a)}/result/{encodeURIComponent(a.id)}">{dateText(a.finishedAt!)}</a>
          <span>{t(`tests.${testOf(a)}.title`)}</span>
          <span>{d ? scoreText(d) : t('tests.result.rightOf', { right: a.partOrder.reduce((n, p) => n + rawCounts(a, bank, p).right, 0), total: a.partOrder.reduce((n, p) => n + rawCounts(a, bank, p).total, 0) })}</span>
          {#if !isMain(a, all)}<span class="cf-tests-tag">{t('tests.hub.practiceTag')}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>
