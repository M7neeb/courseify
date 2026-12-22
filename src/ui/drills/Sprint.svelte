<script lang="ts">
  // Mental arithmetic against the clock: one minute, the next sum comes as soon as the answer is right.
  import { tick, untrack } from 'svelte';
  import type { Level } from '../../core/drills.ts';
  import { drillStats, recordDrill } from '../../core/drillsStore.svelte.ts';
  import { SPRINT_MS, sprintSum, type Sum } from '../../core/headTraining.ts';
  import { recordActivity } from '../../core/state.svelte.ts';
  import { tIn } from '../../i18n/i18n.ts';

  let { level, lang }: { level: Level; lang: string } = $props();
  const tr = (key: string, vars: Record<string, string | number> = {}) => tIn(lang, key, vars);

  let phase = $state<'ready' | 'running' | 'done'>('ready');
  let sum = $state.raw<Sum>({ text: '', answer: 0 });
  let given = $state('');
  let right = $state(0);
  let skipped = $state<Sum[]>([]);
  let left = $state(SPRINT_MS);
  let record = $state(false);
  let ends = 0;
  let clock: ReturnType<typeof setInterval> | undefined;
  let input = $state<HTMLInputElement>();
  const best = $derived(drillStats.stats[`sprint-${level}`]?.best ?? 0);

  const show = (s: Sum) => s.text.replace('% of', tr('sprint.percentOf')).replace(' : ', lang === 'de' ? ' : ' : ' ÷ ');

  function nextSum() {
    const before = sum.text;
    do sum = sprintSum(Math.random, level);
    while (sum.text === before);
    given = '';
  }

  async function start() {
    right = 0;
    skipped = [];
    record = false;
    nextSum();
    phase = 'running';
    left = SPRINT_MS;
    ends = Date.now() + SPRINT_MS;
    clearInterval(clock);
    clock = setInterval(() => {
      left = Math.max(0, ends - Date.now());
      if (left === 0) void finish();
    }, 200);
    await tick();
    input?.focus();
  }

  async function finish() {
    clearInterval(clock);
    phase = 'done';
    record = right > best;
    await recordDrill(`sprint-${level}`, true, right);
    await recordDrill('sprint', true, 0);
    if (right > 0) await recordActivity('correct');
  }

  function typed() {
    if (given.trim() !== String(sum.answer)) return;
    right += 1;
    nextSum();
  }

  function skip() {
    skipped = [...skipped, sum];
    nextSum();
    input?.focus();
  }

  $effect(() => {
    void level;
    untrack(() => (phase = 'ready'));
    return () => clearInterval(clock);
  });
</script>

<div class="drill-card">
  {#if phase === 'running'}
    <div class="sprint-bar"><span>{tr('sprint.left', { n: Math.ceil(left / 1000) })}</span><span>{tr('sprint.right', { n: right })}</span></div>
    <p class="sprint-sum" data-testid="sprint-sum">{show(sum)}</p>
    <form class="drill-form" onsubmit={(e) => e.preventDefault()}>
      <label class="drill-answer">
        <span class="sr-only">{tr('drill.answer')}</span>
        <input bind:this={input} bind:value={given} oninput={typed} type="text" inputmode="numeric" autocomplete="off" maxlength="6" aria-label={tr('drill.answer')} />
      </label>
      <button type="button" class="btn" onclick={skip}>{tr('sprint.skip')}</button>
    </form>
  {:else}
    {#if phase === 'done'}
      <div class="drill-feedback" role="status">
        <p class="nback-score">{tr('sprint.score', { n: right })}</p>
        {#if record}<p>{tr('sprint.record')}</p>{/if}
      </div>
      {#if skipped.length > 0}
        <p>{tr('sprint.skipped')}</p>
        <ul class="sprint-skipped">{#each skipped as s, i (i)}<li>{show(s)} = <strong>{s.answer}</strong></li>{/each}</ul>
      {/if}
    {:else}
      <p class="drill-line">{tr('sprint.ask')}</p>
    {/if}
    <div class="drill-form"><button type="button" class="btn" onclick={start}>{tr(phase === 'done' ? 'nback.restart' : 'nback.start')}</button></div>
    {#if best > 0}<p class="muted small">{tr('sprint.best', { n: best })}</p>{/if}
  {/if}
</div>
