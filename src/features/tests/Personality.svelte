<script lang="ts">
  // The Big Five questionnaire: its page, five pages of ten statements, and the result.
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { app } from '../../core/state.svelte.ts';
  import { iq, loadIq, saveAnswers } from '../../core/iq/iqStore.svelte.ts';
  import { PER_PAGE, sameAnswers, startPersonality, STATEMENTS, traitScores } from '../../core/tests/personality.ts';
  import type { TestView } from '../../core/types.ts';
  import { dateText } from './format.ts';
  import RatePages from './RatePages.svelte';

  let { view, id }: { view?: TestView; id?: string } = $props();
  onMount(() => void loadIq());

  const lang = $derived(app.settings.uiLanguage === 'de' ? 'de' : 'en');
  const runs = $derived(iq.record.personality ?? []);
  const done = $derived(runs.filter((r) => r.finishedAt).sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!)));
  const open = $derived(runs.filter((r) => !r.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]);
  const shown = $derived(view === 'result' ? done.find((r) => r.id === id) : undefined);
  const before = $derived(shown ? done[done.indexOf(shown) + 1] : undefined);
</script>

{#if view === 'run'}
  {#if iq.loaded}
    <RatePages name="personality" statements={STATEMENTS.map((s) => s[lang])} perPage={PER_PAGE} start={open ?? startPersonality(new Date(), Math.random)} save={(r) => saveAnswers('personality', r)} />
  {/if}
{:else}
  <section class="cf-tests">
    <a class="cf-tests-back" href={view === 'result' ? '#/tests/personality' : '#/tests'}>{view === 'result' ? t('tests.personality.title') : t('tests.iq.back')}</a>
    {#if view === 'result' && iq.loaded}
      {#if shown}
        <header class="cf-tests-head">
          <p class="cf-tests-meta">{t('tests.personality.title')}</p>
          <h1>{t('tests.result.title')}</h1>
          <p class="cf-tests-lead">{t('tests.result.taken', { date: dateText(shown.finishedAt!) })}</p>
        </header>
        {#if sameAnswers(shown)}<p class="cf-iq-warning">{t('tests.personality.same')}</p>{/if}
        <p class="cf-rate-lead">{t('tests.personality.read')}</p>
        <ul class="cf-iq-parts">
          {#each traitScores(shown) as s, i (s.trait)}
            <li data-testid="big5-trait">
              <span class="cf-iq-part-name">{t('tests.trait.' + s.trait)}</span>
              <span class="cf-iq-part-score">{t('tests.rate.of5', { n: s.mean.toLocaleString(app.settings.uiLanguage, { minimumFractionDigits: 1 }) })}</span>
              <span class="cf-iq-part-bar" aria-hidden="true"><span class="dot" style:left="{((s.mean - 1) / 4) * 100}%"></span></span>
              <p class="cf-rate-text">{t(`tests.trait.${s.trait}.${s.level}`)}</p>
              {#if !sameAnswers(shown)}<span class="cf-iq-part-range">{t('tests.rate.above', { n: s.above })}</span>{/if}
              {#if before}<span class="cf-iq-part-range">{t('tests.rate.before', { n: traitScores(before)[i].mean.toLocaleString(app.settings.uiLanguage, { minimumFractionDigits: 1 }) })}</span>{/if}
            </li>
          {/each}
        </ul>
        <h2>{t('tests.result.readTitle')}</h2>
        <ul class="cf-tests-rules">
          <li>{t('tests.personality.note1')}</li>
          <li>{t('tests.personality.note2')}</li>
          <li>{t('tests.personality.note3')}</li>
        </ul>
      {:else}
        <h1>{t('tests.result.missing')}</h1>
      {/if}
      <p><a class="btn" href="#/tests/personality/run">{t('tests.result.again')}</a></p>
    {:else if view !== 'result'}
      <header class="cf-tests-head">
        <h1>{t('tests.personality.title')}</h1>
        <p class="cf-tests-lead">{t('tests.personality.lead')}</p>
      </header>
      <h2>{t('tests.iq.howTitle')}</h2>
      <ul class="cf-tests-rules">
        <li>{t('tests.personality.how1')}</li>
        <li>{t('tests.personality.how2')}</li>
        <li>{t('tests.personality.how3')}</li>
      </ul>
      <div class="cf-tests-go">
        {#if open}<p class="cf-tests-note">{t('tests.hub.openLine')}</p>{/if}
        <a class="btn primary" href="#/tests/personality/run">{open ? t('tests.iq.continue') : t('tests.iq.start')}</a>
      </div>
      <h2>{t('tests.rate.sourcesTitle')}</h2>
      <p>{t('tests.personality.source')}</p>
      <ol class="cf-tests-papers">
        <li>Goldberg, L. R. (1992). The development of markers for the Big-Five factor structure. Psychological Assessment, 4(1), 26–42.</li>
        <li>International Personality Item Pool: ipip.ori.org</li>
        <li>Open-Source Psychometrics Project: openpsychometrics.org/_rawdata</li>
      </ol>
      {#if done.length}
        <h2>{t('tests.hub.historyTitle')}</h2>
        <ul class="cf-tests-history">
          {#each done as r (r.id)}<li><a href="#/tests/personality/result/{r.id}">{dateText(r.finishedAt!)}</a></li>{/each}
        </ul>
      {/if}
    {/if}
  </section>
{/if}
