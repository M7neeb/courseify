<script lang="ts">
  // The Big Five questionnaire: its page, five pages of ten statements, and the result.
  import { onMount, tick } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { app } from '../../core/state.svelte.ts';
  import { iq, loadIq, savePersonality } from '../../core/iq/iqStore.svelte.ts';
  import { finishPersonality, openPage, PER_PAGE, rate, sameAnswers, startPersonality, STATEMENTS, traitScores, type PersonalityRun } from '../../core/tests/personality.ts';
  import type { TestView } from '../../core/types.ts';
  import { dateText } from './format.ts';

  let { view, id }: { view?: TestView; id?: string } = $props();

  const PAGES = STATEMENTS.length / PER_PAGE;
  const lang = $derived(app.settings.uiLanguage === 'de' ? 'de' : 'en');

  const runs = $derived(iq.record.personality ?? []);
  const done = $derived(runs.filter((r) => r.finishedAt).sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!)));
  const open = $derived(runs.filter((r) => !r.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]);
  const shown = $derived(view === 'result' ? done.find((r) => r.id === id) : undefined);
  const before = $derived(shown ? done[done.indexOf(shown) + 1] : undefined);

  let run = $state.raw<PersonalityRun>();
  let page = $state(0);
  let missing = $state(false);
  let top = $state<HTMLElement>();

  onMount(async () => {
    await loadIq();
    if (view !== 'run') return;
    run = open ?? startPersonality(new Date(), Math.random);
    page = openPage(run);
  });

  const here = $derived(STATEMENTS.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((s, i) => ({ text: s[lang], index: page * PER_PAGE + i })));

  function choose(index: number, value: number) {
    run = rate(run!, index, value);
    void savePersonality(run);
  }

  async function go(to: number) {
    page = to;
    missing = false;
    await tick();
    window.scrollTo({ top: 0 });
    top?.focus({ preventScroll: true });
  }

  async function next() {
    const gap = here.find((s) => run!.answers[s.index] === null);
    if (gap) {
      missing = true;
      const el = document.getElementById(`cf-big5-${gap.index}-1`);
      el?.closest('fieldset')?.scrollIntoView({ block: 'center' });
      el?.focus({ preventScroll: true });
      return;
    }
    if (page < PAGES - 1) return go(page + 1);
    run = finishPersonality(run!, new Date());
    await savePersonality(run);
    location.replace(`#/tests/personality/result/${run.id}`);
  }
</script>

{#if view === 'run'}
  <section class="cf-tests cf-iq-run">
    <div class="cf-iq-bar">
      <span>{t('tests.personality.title')}</span>
      {#if run}<span data-testid="big5-page">{t('tests.personality.page', { n: page + 1, total: PAGES })}</span>{/if}
      <a class="cf-iq-leave" href="#/tests/personality">{t('tests.run.leave')}</a>
    </div>
    {#if run}
      <h1 class="cf-iq-ask" tabindex="-1" bind:this={top}>{t('tests.personality.ask')}</h1>
      <p class="cf-tests-note">{t('tests.personality.scale')}</p>
      {#each here as s (s.index)}
        <fieldset class="cf-big5" class:open={missing && run.answers[s.index] === null}>
          <legend>{s.text}</legend>
          <div class="cf-big5-row">
            {#each [1, 2, 3, 4, 5] as v (v)}
              <label>
                <input id="cf-big5-{s.index}-{v}" type="radio" name="big5-{s.index}" value={v} checked={run.answers[s.index] === v} onchange={() => choose(s.index, v)} aria-label={t('tests.personality.rate' + v)} />
                <span aria-hidden="true">{v}</span>
              </label>
            {/each}
          </div>
        </fieldset>
      {/each}
      {#if missing}<p role="alert">{t('tests.personality.missing')}</p>{/if}
      <div class="cf-iq-actions">
        <button class="btn primary" type="button" onclick={next}>{page < PAGES - 1 ? t('tests.personality.next') : t('tests.personality.finish')}</button>
        {#if page > 0}<button class="btn" type="button" onclick={() => go(page - 1)}>{t('tests.personality.back')}</button>{/if}
      </div>
    {/if}
  </section>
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
        <p class="cf-big5-lead">{t('tests.personality.read')}</p>
        <ul class="cf-iq-parts">
          {#each traitScores(shown) as s, i (s.trait)}
            <li data-testid="big5-trait">
              <span class="cf-iq-part-name">{t('tests.trait.' + s.trait)}</span>
              <span class="cf-iq-part-score">{t('tests.personality.of5', { n: s.mean.toLocaleString(app.settings.uiLanguage, { minimumFractionDigits: 1 }) })}</span>
              <span class="cf-iq-part-bar" aria-hidden="true"><span class="dot" style:left="{((s.mean - 1) / 4) * 100}%"></span></span>
              <p class="cf-big5-text">{t(`tests.trait.${s.trait}.${s.level}`)}</p>
              {#if before}<span class="cf-iq-part-range">{t('tests.personality.before', { n: traitScores(before)[i].mean.toLocaleString(app.settings.uiLanguage, { minimumFractionDigits: 1 }) })}</span>{/if}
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
      <h2>{t('tests.about.sourcesTitle')}</h2>
      <p>{t('tests.personality.source')}</p>
      <ol class="cf-tests-papers">
        <li>Goldberg, L. R. (1992). The development of markers for the Big-Five factor structure. Psychological Assessment, 4(1), 26–42.</li>
        <li>International Personality Item Pool: ipip.ori.org</li>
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
