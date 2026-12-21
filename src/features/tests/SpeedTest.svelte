<script lang="ts">
  // The speed test: its page, four practice rows, the two minutes, and a run's result.
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { iq, loadIq, saveSpeed } from '../../core/iq/iqStore.svelte.ts';
  import { bestSpeed, SPEED_MS, speedRow, speedScore, type SpeedRow, type SpeedRun } from '../../core/tests/speed.ts';
  import type { TestView } from '../../core/types.ts';
  import { dateText } from './format.ts';
  import Mark from './Mark.svelte';

  let { view, id }: { view?: TestView; id?: string } = $props();
  onMount(() => void loadIq());

  const PRACTICE = 4;
  const fast = ['localhost', '127.0.0.1'].includes(location.hostname) && !!(window as unknown as { __iqFast?: boolean }).__iqFast;
  const total = fast ? 6000 : SPEED_MS;

  let stage = $state<'ready' | 'practice' | 'run' | 'broken'>('ready');
  let row = $state<SpeedRow>(speedRow(Math.random));
  let tried = $state(0);
  let verdict = $state<boolean | null>(null);
  let right = 0;
  let wrong = 0;
  let endsAt = 0;
  let left = $state(0);

  const runs = $derived([...(iq.record.speed ?? [])].sort((a, b) => b.at.localeCompare(a.at)));
  const best = $derived(bestSpeed(runs));
  const shown = $derived(view === 'result' ? runs.find((r) => r.id === id) : undefined);

  function startPractice() {
    tried = 0;
    verdict = null;
    row = speedRow(Math.random);
    stage = 'practice';
  }

  function startRun() {
    right = 0;
    wrong = 0;
    row = speedRow(Math.random);
    endsAt = performance.now() + total;
    left = total;
    stage = 'run';
  }

  function reply(yes: boolean) {
    if (stage === 'practice') {
      if (verdict !== null) return;
      verdict = yes === row.hit;
      return;
    }
    if (stage !== 'run') return;
    if (performance.now() >= endsAt) return finish();
    if (yes === row.hit) right++;
    else wrong++;
    row = speedRow(Math.random);
  }

  function nextPractice() {
    tried++;
    verdict = null;
    row = speedRow(Math.random);
  }

  function finish() {
    if (stage !== 'run') return;
    stage = 'ready';
    const now = new Date();
    const run: SpeedRun = { id: `s-${now.getTime().toString(36)}`, at: now.toISOString(), right, wrong };
    void saveSpeed(run).then(() => location.replace(`#/tests/speed/result/${run.id}`));
  }

  $effect(() => {
    if (stage !== 'run') return;
    const tick = setInterval(() => {
      left = Math.max(0, endsAt - performance.now());
      if (left === 0) finish();
    }, 200);
    // The two minutes can't be paused, so a run someone left halfway is thrown away.
    const onHide = () => {
      if (document.visibilityState === 'hidden') stage = 'broken';
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onHide);
    };
  });

  function onkeydown(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (stage !== 'run' && stage !== 'practice')) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    if (stage === 'practice' && verdict !== null) return;
    reply(e.key === 'ArrowRight');
  }
</script>

<svelte:window {onkeydown} />

{#snippet task()}
  <div class="cf-speed-row" data-testid="speed-row" data-hit={fast ? row.hit : undefined}>
    <div class="cf-speed-look">{#each row.look as m (m)}<Mark n={m} />{/each}</div>
    <div class="cf-speed-marks">{#each row.row as m (m)}<Mark n={m} />{/each}</div>
  </div>
{/snippet}

{#snippet buttons()}
  <div class="cf-speed-answer">
    <button class="btn" type="button" onclick={() => reply(false)}>{t('tests.speed.no')}</button>
    <button class="btn" type="button" onclick={() => reply(true)}>{t('tests.speed.yes')}</button>
  </div>
{/snippet}

{#if view === 'run'}
  <section class="cf-tests cf-iq-run">
    <div class="cf-iq-bar">
      <span>{t('tests.speed.title')}</span>
      {#if stage === 'run'}<span data-testid="speed-left">{t('tests.speed.left', { n: Math.ceil(left / 1000) })}</span>{/if}
      <a class="cf-iq-leave" href="#/tests/speed">{t('tests.speed.stop')}</a>
    </div>
    {#if stage === 'run'}
      <h1 class="cf-iq-ask">{t('tests.speed.ask')}</h1>
      {@render task()}
      {@render buttons()}
    {:else if stage === 'practice' && tried < PRACTICE}
      <h1 class="cf-iq-ask">{t('tests.speed.ask')}</h1>
      {@render task()}
      {#if verdict === null}
        {@render buttons()}
      {:else}
        <div class="cf-iq-explain" data-testid="speed-verdict">
          <p><strong>{verdict ? t('tests.speed.good') : t('tests.speed.bad')}</strong> {row.hit ? t('tests.speed.was') : t('tests.speed.wasNot')}</p>
          <button class="btn primary" type="button" onclick={nextPractice}>{t('tests.speed.next')}</button>
        </div>
      {/if}
    {:else}
      <div class="cf-iq-part">
        <h1>{stage === 'broken' ? t('tests.speed.brokenTitle') : t('tests.speed.readyTitle')}</h1>
        <p>{stage === 'broken' ? t('tests.speed.brokenText') : t('tests.speed.readyText')}</p>
        <div class="cf-iq-actions">
          <button class="btn primary" type="button" disabled={!iq.loaded} onclick={startRun}>{t('tests.speed.start')}</button>
          {#if stage !== 'broken'}<button class="btn" type="button" onclick={startPractice}>{t('tests.speed.practice')}</button>{/if}
        </div>
      </div>
    {/if}
  </section>
{:else}
  <section class="cf-tests">
    <a class="cf-tests-back" href={view === 'result' ? '#/tests/speed' : '#/tests'}>{view === 'result' ? t('tests.speed.title') : t('tests.iq.back')}</a>
    {#if view === 'result' && iq.loaded}
      {#if shown}
        <header class="cf-tests-head">
          <p class="cf-tests-meta">{t('tests.speed.title')}</p>
          <h1>{t('tests.result.title')}</h1>
          <p class="cf-tests-lead">{t('tests.result.taken', { date: dateText(shown.at) })}</p>
        </header>
        <div class="cf-iq-overall">
          <p class="cf-iq-score-unit">{t('tests.speed.points')}</p>
          <p class="cf-iq-score" data-testid="speed-score">{speedScore(shown)}</p>
          <p class="cf-iq-range">{t('tests.speed.made', { right: shown.right, wrong: shown.wrong })}</p>
        </div>
        {#if runs.length > 1 && best}
          <p>{best.id === shown.id ? t('tests.speed.isBest') : t('tests.speed.best', { n: speedScore(best), date: dateText(best.at) })}</p>
        {/if}
        <p class="cf-tests-note">{t('tests.speed.noNorm')}</p>
      {:else}
        <h1>{t('tests.result.missing')}</h1>
      {/if}
      <p><a class="btn" href="#/tests/speed/run">{t('tests.result.again')}</a></p>
    {:else if view !== 'result'}
      <header class="cf-tests-head">
        <h1>{t('tests.speed.title')}</h1>
        <p class="cf-tests-lead">{t('tests.speed.lead')}</p>
      </header>
      <h2>{t('tests.iq.howTitle')}</h2>
      <ul class="cf-tests-rules">
        <li>{t('tests.speed.how1')}</li>
        <li>{t('tests.speed.how2')}</li>
        <li>{t('tests.speed.how3')}</li>
        <li>{t('tests.speed.how4')}</li>
      </ul>
      <div class="cf-tests-go"><a class="btn primary" href="#/tests/speed/run">{t('tests.iq.start')}</a></div>
      <p>{t('tests.speed.noNorm')}</p>
      {#if runs.length}
        <h2>{t('tests.speed.runs')}</h2>
        <ul class="cf-tests-history">
          {#each runs as r (r.id)}
            <li>
              <a href="#/tests/speed/result/{r.id}">{dateText(r.at)}</a>
              <span>{t('tests.speed.score', { n: speedScore(r) })}</span>
              {#if runs.length > 1 && r.id === best?.id}<span class="cf-tests-tag">{t('tests.speed.bestTag')}</span>{/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
{/if}
