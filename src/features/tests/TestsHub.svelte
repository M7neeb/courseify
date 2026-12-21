<script lang="ts">
  // The Tests page. One test for now: its entry carries the main IQ result, a test left open with
  // the parts done so far, and every attempt once there is more than one.
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { iq, loadIq } from '../../core/iq/iqStore.svelte.ts';
  import { isMain, mainAttempt, overallResult, partDone, partNumber, partResult, rawCounts, unfinishedAttempt } from '../../core/iq/attempt.ts';
  import { loadBank } from '../../core/iq/bank.ts';
  import { dateText, iqText, rangeText, scoreText } from './format.ts';

  onMount(() => void loadIq());
  const bank = loadBank();

  const all = $derived(iq.record.attempts);
  const finished = $derived(all.filter((a) => a.finishedAt).sort((x, y) => y.finishedAt!.localeCompare(x.finishedAt!)));
  // Under 16 nothing is the main result, so the card links to the newest finished attempt instead.
  const main = $derived(mainAttempt(all) ?? finished[0]);
  const result = $derived(main ? overallResult(main, bank) : null);
  const open = $derived(unfinishedAttempt(all));
  const openParts = $derived(
    open
      ? open.partOrder
          .filter((p) => partDone(open, p))
          .map((part) => {
            const d = partResult(open, bank, part);
            return { part, score: d ? scoreText(d).toLowerCase() : t('tests.result.rightOf', rawCounts(open, bank, part)) };
          })
      : []
  );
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
        <p class="cf-tests-result">{t('tests.iq.resultLine', { date: dateText(main.finishedAt!), iq: iqText(result), range: rangeText(result) })}</p>
      {:else if main}
        <p class="cf-tests-result">{t('tests.hub.seeFrom', { date: dateText(main.finishedAt!) })}</p>
      {/if}
      {#if open}
        <p class="cf-tests-note">{t('tests.iq.openLine', { n: partNumber(open) })}</p>
        {#if openParts.length}
          <ul class="cf-tests-parts-done">
            {#each openParts as row (row.part)}
              <li data-testid="iq-part">{t('tests.hub.partLine', { part: t('tests.part.' + row.part), score: row.score })}</li>
            {/each}
          </ul>
          <p class="cf-tests-note">{t('tests.result.unfinished')}</p>
        {/if}
      {/if}
      <p class="cf-tests-meta">{t('tests.iq.meta')}</p>
      {#if main}
        <p class="cf-tests-more"><a href="#/tests/iq/result/{encodeURIComponent(main.id)}">{t('tests.hub.see')}</a></p>
      {/if}
    </li>
  </ul>

  {#if finished.length > 1}
    <h2>{t('tests.hub.historyTitle')}</h2>
    <ul class="cf-tests-history" data-testid="iq-history">
      {#each finished as a (a.id)}
        {@const d = overallResult(a, bank)}
        <li>
          <a href="#/tests/iq/result/{encodeURIComponent(a.id)}">{dateText(a.finishedAt!)}</a>
          <span>{d ? scoreText(d) : t('tests.result.rightOf', { right: a.partOrder.reduce((n, p) => n + rawCounts(a, bank, p).right, 0), total: a.partOrder.reduce((n, p) => n + rawCounts(a, bank, p).total, 0) })}</span>
          {#if !isMain(a, all)}<span class="cf-tests-tag">{t('tests.hub.practiceTag')}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>
