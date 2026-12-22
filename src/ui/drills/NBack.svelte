<script lang="ts">
  // n-back: tap when the square is where it was n steps ago. One round takes about a minute.
  import { untrack } from 'svelte';
  import type { Level } from '../../core/drills.ts';
  import { drillStats, recordDrill } from '../../core/drillsStore.svelte.ts';
  import { NBACK_LIT_MS, NBACK_PASS, NBACK_STEP_MS, nbackPlaces, nbackResult, type NbackResult } from '../../core/headTraining.ts';
  import { recordActivity } from '../../core/state.svelte.ts';
  import { tIn } from '../../i18n/i18n.ts';

  let { level: n, lang }: { level: Level; lang: string } = $props();
  const tr = (key: string, vars: Record<string, string | number> = {}) => tIn(lang, key, vars);

  let places = $state.raw<number[]>([]);
  let taps = new Set<number>();
  let at = $state(-1);
  let lit = $state(false);
  let tapped = $state(false);
  let running = $state(false);
  let result = $state<NbackResult | null>(null);
  let card = $state<HTMLElement>();
  let steps = $state(1);
  let timers: ReturnType<typeof setTimeout>[] = [];
  const best = $derived(drillStats.stats[`nback-${n}`]?.best ?? 0);

  function clear() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function stop() {
    clear();
    running = false;
    lit = false;
  }

  function start() {
    // On a small phone the button would sit under the bar at the bottom.
    card?.scrollIntoView({ block: 'start' });
    clear();
    places = nbackPlaces(Math.random, n);
    steps = places.length;
    taps = new Set();
    result = null;
    running = true;
    at = -1;
    tapped = false;
    timers = [setTimeout(step, 1000)];
  }

  function step() {
    if (at === places.length - 1) return void finish();
    at += 1;
    lit = true;
    tapped = false;
    timers = [setTimeout(() => (lit = false), NBACK_LIT_MS), setTimeout(step, NBACK_STEP_MS)];
  }

  async function finish() {
    stop();
    result = nbackResult(places, n, taps);
    await recordDrill(`nback-${n}`, true, result.percent);
    await recordDrill('nback', true, 0);
    if (result.percent >= NBACK_PASS) await recordActivity('correct');
  }

  function same() {
    if (!running || at < 0 || tapped) return;
    tapped = true;
    taps.add(at);
  }

  function onkeydown(event: KeyboardEvent) {
    if (!running || event.key !== ' ' || event.repeat) return;
    event.preventDefault();
    same();
  }

  // Another level ends the round, and so does leaving the app: the squares would run on unseen.
  $effect(() => {
    void n;
    untrack(() => {
      stop();
      result = null;
    });
    const hidden = () => document.visibilityState === 'hidden' && stop();
    document.addEventListener('visibilitychange', hidden);
    return () => {
      clear();
      document.removeEventListener('visibilitychange', hidden);
    };
  });
</script>

<svelte:window {onkeydown} />

<div class="drill-card nback-card" bind:this={card}>
  <p class="drill-line">{tr(n === 1 ? 'nback.askOne' : 'nback.ask', { n })}</p>
  <div class="nback-board" role="img" aria-label={tr('nback.board')} data-testid="nback" data-step={at} data-lit={lit ? places[at] : ''}>
    {#each { length: 9 } as _, i (i)}<span class:lit={lit && places[at] === i}></span>{/each}
  </div>
  {#if running}
    <button type="button" class="btn nback-same" class:done={tapped} onclick={same}>{tr('nback.same')}</button>
    <p class="muted small">{tr('nback.step', { i: Math.max(1, at + 1), total: steps })}</p>
  {:else}
    {#if result}
      <div class="drill-feedback" role="status">
        <p class="nback-score">{result.percent} %</p>
        <p>{tr('nback.result', { found: result.found, targets: result.targets, wrong: result.wrong })}</p>
        <p>{result.percent >= NBACK_PASS ? tr(n < 3 ? 'nback.up' : 'nback.top') : tr('nback.again')}</p>
      </div>
    {/if}
    <div class="drill-form"><button type="button" class="btn" onclick={start}>{tr(result ? 'nback.restart' : 'nback.start')}</button></div>
    {#if best > 0}<p class="muted small">{tr('nback.best', { n: best })}</p>{/if}
    <p class="muted small">{tr('nback.honest')}</p>
  {/if}
</div>
