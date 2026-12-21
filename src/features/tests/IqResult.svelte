<script lang="ts">
  // One attempt's result: the overall score with its range, where that sits, the parts (or, in the
  // smaller tests, right answers per kind of puzzle), and how to read it. Never a puzzle or an answer.
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { iq, loadIq } from '../../core/iq/iqStore.svelte.ts';
  import { attemptWarning, isMain, longestSpans, mainAttempt, overallResult, partResult, rawCounts, testOf, typeCounts } from '../../core/iq/attempt.ts';
  import type { TestId } from '../../core/iq/plans.ts';
  import { loadBank } from '../../core/iq/bank.ts';
  import { IQ_CEILING, IQ_FLOOR } from '../../core/iq/score.ts';
  import { shareText } from '../../ui/shareText.ts';
  import BellCurve from './BellCurve.svelte';
  import { dateText, rangeText, scoreText } from './format.ts';

  let { test, id }: { test: TestId; id?: string } = $props();

  onMount(() => void loadIq());
  const bank = loadBank();

  const a = $derived(iq.record.attempts.find((x) => x.id === id && testOf(x) === test));
  const name = $derived(t(`tests.${test}.title`));
  const main = $derived(a ? isMain(a, iq.record.attempts) : false);
  const first = $derived(mainAttempt(iq.record.attempts, test));
  const overall = $derived(a ? overallResult(a, bank) : null);
  const child = $derived(a?.age === 'under16');
  const parts = $derived(
    a ? a.partOrder.map((part) => ({ part, d: partResult(a, bank, part), raw: rawCounts(a, bank, part) })) : []
  );

  let shared = $state('');
  async function share() {
    if (!overall) return;
    const res = await shareText(t('tests.result.shareText', { test: name, score: scoreText(overall).toLowerCase(), range: rangeText(overall) }));
    shared = res === 'copied' ? t('tests.result.copied') : '';
  }

  const LO = 55;
  const HI = 145;
  const pos = (v: number) => `${((Math.min(HI, Math.max(LO, v)) - LO) / (HI - LO)) * 100}%`;
</script>

<section class="cf-tests cf-iq-result" data-testid="iq-result">
  <a class="cf-tests-back" href="#/tests">{t('tests.title')}</a>

  {#if !iq.loaded}
    <p class="cf-tests-note">{t('tests.run.loading')}</p>
  {:else if !a || !a.finishedAt}
    <h1>{t('tests.result.missing')}</h1>
    <p><a href="#/tests/{test}">{name}</a></p>
  {:else}
    <header class="cf-tests-head">
      {#if test !== 'iq'}<p class="cf-tests-meta">{name}</p>{/if}
      <h1>{main ? t('tests.result.title') : t('tests.result.practiceTitle')}</h1>
      <p class="cf-tests-lead">{t('tests.result.taken', { date: dateText(a.finishedAt) })}</p>
    </header>

    {#if !main && first?.finishedAt}
      <p class="cf-tests-note">{t('tests.result.practiceNote', { date: dateText(first.finishedAt) })}</p>
    {/if}

    {#if attemptWarning(a)}
      <p class="cf-iq-warning">{t('tests.result.warning')}</p>
    {/if}

    {#if overall && !child}
      <div class="cf-iq-overall" data-testid="iq-overall">
        <p class="cf-iq-score-unit">{test === 'iq' || test === 'short' ? 'IQ' : t('tests.result.scale')}</p>
        <p class="cf-iq-score">{scoreText(overall)}</p>
        <p class="cf-iq-range">{rangeText(overall)}</p>
      </div>
      <p>{t('tests.result.percentile', { p: overall.percentile })} <span data-testid="iq-label" class="cf-iq-label">{t('tests.label.' + overall.label)}</span></p>
      <BellCurve d={overall} />
      {#if overall.iq < IQ_FLOOR}
        <p>{t('tests.result.low')}</p>
      {:else if overall.iq > IQ_CEILING - 10}
        <p>{t('tests.result.high')}</p>
      {/if}
    {/if}

    {#if test !== 'iq'}
      <h2>{t(test === 'memory' ? 'tests.result.rowsTitle' : 'tests.result.kindsTitle')}</h2>
      {#if child}<p>{t('tests.result.under16')}</p>{/if}
      <ul class="cf-iq-parts">
        {#if test === 'memory'}
          {#each longestSpans(a) as row (row.kind)}
            <li data-testid="iq-kind"><span class="cf-iq-part-name">{t('tests.spanName.' + row.kind)}</span><span class="cf-iq-part-score">{row.longest ? t('tests.result.longest', { n: row.longest }) : t('tests.result.noRow')}</span></li>
          {/each}
        {:else}
          {#each typeCounts(a, bank) as row (row.type)}
            <li data-testid="iq-kind"><span class="cf-iq-part-name">{t('tests.kind.' + row.type)}</span><span class="cf-iq-part-score">{t('tests.result.rightOf', row)}</span></li>
          {/each}
        {/if}
      </ul>
    {:else}
    <h2>{t('tests.result.partsTitle')}</h2>
    {#if child}<p>{t('tests.result.under16')}</p>{/if}
    <ul class="cf-iq-parts">
      {#each parts as row (row.part)}
        <li data-testid="iq-part">
          <span class="cf-iq-part-name">{t('tests.part.' + row.part)}</span>
          {#if child || !row.d}
            <span class="cf-iq-part-score">{t('tests.result.rightOf', row.raw)}</span>
          {:else}
            <span class="cf-iq-part-score">{scoreText(row.d)}</span>
            <span class="cf-iq-part-bar" aria-hidden="true">
              <span class="range" style:left={pos(row.d.low)} style:right="calc(100% - {pos(row.d.high)})"></span>
              <span class="dot" style:left={pos(row.d.iq)}></span>
            </span>
            <span class="cf-iq-part-range">{rangeText(row.d)}</span>
          {/if}
        </li>
      {/each}
    </ul>
    {/if}

    <h2>{t('tests.result.readTitle')}</h2>
    <ul class="cf-tests-rules">
      {#if test !== 'iq'}<li>{t(test === 'short' ? 'tests.result.readShort' : 'tests.result.readOne')}</li>{/if}
      <li>{t('tests.result.read1')}</li>
      <li>{t('tests.result.read2')}</li>
      <li>{t('tests.result.read3')}</li>
    </ul>

    <div class="cf-iq-actions">
      {#if overall && !child}
        <button class="btn" type="button" onclick={share}>{t('tests.result.share')}</button>
        {#if shared}<span class="cf-tests-note" role="status">{shared}</span>{/if}
      {/if}
      <a class="btn" href="#/tests/{test}">{t('tests.result.again')}</a>
    </div>
    <p><a href="#/tests/iq/about">{t('tests.iq.aboutLink')}</a></p>
  {/if}
</section>
