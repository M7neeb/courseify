<script lang="ts">
  // The career interests questionnaire: its page, the 48 activities, and the six areas as a result.
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { app } from '../../core/state.svelte.ts';
  import { iq, loadIq, saveAnswers } from '../../core/iq/iqStore.svelte.ts';
  import { ACTIVITIES, ACTIVITIES_PER_PAGE, areaScores, startInterests, topAreas } from '../../core/tests/interests.ts';
  import type { TestView } from '../../core/types.ts';
  import { dateText } from './format.ts';
  import RatePages from './RatePages.svelte';

  let { view, id }: { view?: TestView; id?: string } = $props();
  onMount(() => void loadIq());

  const lang = $derived(app.settings.uiLanguage === 'de' ? 'de' : 'en');
  const runs = $derived(iq.record.interests ?? []);
  const done = $derived(runs.filter((r) => r.finishedAt).sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!)));
  const open = $derived(runs.filter((r) => !r.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]);
  const shown = $derived(view === 'result' ? done.find((r) => r.id === id) : undefined);
  const before = $derived(shown ? done[done.indexOf(shown) + 1] : undefined);
  const scores = $derived(shown ? areaScores(shown) : []);
  const earlier = $derived(before ? areaScores(before) : []);
  const top = $derived(scores.length ? topAreas(scores) : []);

  const num = (n: number) => n.toLocaleString(app.settings.uiLanguage, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const names = $derived(new Intl.ListFormat(app.settings.uiLanguage, { type: 'conjunction' }).format(top.map((a) => t('tests.area.' + a))));
</script>

{#if view === 'run'}
  {#if iq.loaded}
    <RatePages name="interests" statements={ACTIVITIES.map((a) => a[lang])} perPage={ACTIVITIES_PER_PAGE} start={open ?? startInterests(new Date(), Math.random)} save={(r) => saveAnswers('interests', r)} />
  {/if}
{:else}
  <section class="cf-tests">
    <a class="cf-tests-back" href={view === 'result' ? '#/tests/interests' : '#/tests'}>{view === 'result' ? t('tests.interests.title') : t('tests.iq.back')}</a>
    {#if view === 'result' && iq.loaded}
      {#if shown}
        <header class="cf-tests-head">
          <p class="cf-tests-meta">{t('tests.interests.title')}</p>
          <h1>{t('tests.result.title')}</h1>
          <p class="cf-tests-lead">{t('tests.result.taken', { date: dateText(shown.finishedAt!) })}</p>
        </header>
        <p class="cf-rate-lead cf-rate-top" data-testid="interests-top">{top.length ? t('tests.interests.top', { areas: names }) : t('tests.interests.flat')}</p>
        <p>{t('tests.interests.read')}</p>
        <ul class="cf-iq-parts">
          {#each scores as s (s.area)}
            {@const was = earlier.find((e) => e.area === s.area)}
            <li data-testid="interests-area">
              <span class="cf-iq-part-name">{t('tests.area.' + s.area)}</span>
              <span class="cf-iq-part-score">{t('tests.rate.of5', { n: num(s.mean) })}</span>
              <span class="cf-iq-part-bar" aria-hidden="true"><span class="dot" style:left="{((s.mean - 1) / 4) * 100}%"></span></span>
              <p class="cf-rate-text">{t(`tests.area.${s.area}.text`)} {t(`tests.area.${s.area}.jobs`)}</p>
              <span class="cf-iq-part-range">{t('tests.rate.above', { n: s.above })}</span>
              {#if was}<span class="cf-iq-part-range">{t('tests.rate.before', { n: num(was.mean) })}</span>{/if}
            </li>
          {/each}
        </ul>
        <h2>{t('tests.result.readTitle')}</h2>
        <ul class="cf-tests-rules">
          <li>{t('tests.interests.note1')}</li>
          <li>{t('tests.interests.note2')}</li>
          <li>{t('tests.interests.note3')}</li>
        </ul>
      {:else}
        <h1>{t('tests.result.missing')}</h1>
      {/if}
      <p><a class="btn" href="#/tests/interests/run">{t('tests.result.again')}</a></p>
    {:else if view !== 'result'}
      <header class="cf-tests-head">
        <h1>{t('tests.interests.title')}</h1>
        <p class="cf-tests-lead">{t('tests.interests.lead')}</p>
      </header>
      <h2>{t('tests.iq.howTitle')}</h2>
      <ul class="cf-tests-rules">
        <li>{t('tests.interests.how1')}</li>
        <li>{t('tests.interests.how2')}</li>
        <li>{t('tests.personality.how3')}</li>
      </ul>
      <div class="cf-tests-go">
        {#if open}<p class="cf-tests-note">{t('tests.hub.openLine')}</p>{/if}
        <a class="btn primary" href="#/tests/interests/run">{open ? t('tests.iq.continue') : t('tests.iq.start')}</a>
      </div>
      <h2>{t('tests.rate.sourcesTitle')}</h2>
      <p>{t('tests.interests.source')}</p>
      <ol class="cf-tests-papers">
        <li>Armstrong, P. I., Allison, W., & Rounds, J. (2008). Development and initial validation of brief public domain RIASEC marker scales. Journal of Vocational Behavior, 73(2), 287–299.</li>
        <li>Open-Source Psychometrics Project: openpsychometrics.org/_rawdata</li>
      </ol>
      {#if done.length}
        <h2>{t('tests.hub.historyTitle')}</h2>
        <ul class="cf-tests-history">
          {#each done as r (r.id)}<li><a href="#/tests/interests/result/{r.id}">{dateText(r.finishedAt!)}</a></li>{/each}
        </ul>
      {/if}
    {/if}
  </section>
{/if}
